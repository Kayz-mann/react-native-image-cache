// Using legacy API from expo-file-system which provides documentDirectory and other utilities
import {
  documentDirectory,
  getInfoAsync,
  makeDirectoryAsync,
  downloadAsync,
  deleteAsync,
  writeAsStringAsync,
  readAsStringAsync,
} from 'expo-file-system/legacy';

import type {
  ImageCacheConfig,
  CacheMetadata,
  PreCacheItem,
  CacheStats,
  IImageCacheService,
} from '../types';

/**
 * Image Cache Service
 *
 * A production-ready image caching solution for React Native apps that solves the
 * pain point of re-downloading images when pre-signed URLs expire (e.g., Amazon S3).
 *
 * ## Key Features:
 * - **True LRU Eviction**: Least Recently Used policy (not just oldest file)
 * - **S3 Presigned URL Support**: Caches image bytes with stable keys, not expiring URLs
 * - **Persistent Storage**: Cached images survive app restarts
 * - **Automatic Management**: Auto-evicts old images when cache size limit is reached
 * - **Concurrency Control**: Prevents memory issues with configurable download limits
 * - **Instagram-like Experience**: Shows cached images even when offline
 *
 * ## How It Works:
 *
 * Instead of caching the presigned URL (which expires every 15 minutes), we:
 * 1. Download the image BYTES from the presigned URL
 * 2. Save it to disk using a STABLE identifier (S3 key: "trade_photo:9:abc123")
 * 3. Next time we need this image, we use the cached bytes (even with a new presigned URL)
 *
 * ## Cache Directory Structure:
 * ```
 * {documentDirectory}/image-cache/
 * ├── trade_photo_9_aad6a00c7dfe5175.jpg
 * ├── trade_photo_9_7df6fe35d8c155c7.jpg
 * └── cache-metadata.json
 * ```
 *
 * ## Example Usage:
 * ```typescript
 * // Get image source - uses cache if available, downloads if not
 * const imageUri = await imageCacheService.getImageSource(
 *   presignedUrl,  // Changes every 15 minutes
 *   's3Key'        // Stable identifier - NEVER changes
 * );
 *
 * // Pre-cache images in background
 * await imageCacheService.preCacheImages([
 *   { url: trade1.serviceImageUrl, cacheKey: trade1.serviceImage },
 *   { url: trade2.serviceImageUrl, cacheKey: trade2.serviceImage },
 * ]);
 * ```
 */

const DEFAULT_CONFIG: Required<ImageCacheConfig> = {
  maxCacheSizeMB: 100,
  maxCacheAgeDays: 30,
  maxConcurrentDownloads: 3,
  enableCompression: false,
  compressionQuality: 0.85,
  onCacheHit: () => {},
  onCacheMiss: () => {},
  onEviction: () => {},
  enableDebugLogging: __DEV__,
};

class ImageCacheService implements IImageCacheService {
  private config: Required<ImageCacheConfig>;
  private cacheDirectory: string;
  private metadataFile: string;
  private cacheMetadata: CacheMetadata = {};
  private metadataLoaded = false;
  private pendingDownloads: Map<string, Promise<string | null>> = new Map();
  private activeDownloads = new Set<string>();
  private downloadQueue: Array<{
    key: string;
    execute: () => Promise<string | null>;
    resolve: (value: string | null) => void;
    reject: (error: any) => void;
  }> = [];

  constructor(config: ImageCacheConfig = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.cacheDirectory = `${documentDirectory}image-cache/`;
    this.metadataFile = `${this.cacheDirectory}cache-metadata.json`;
  }

  /**
   * Update cache configuration
   */
  public updateConfig(config: Partial<ImageCacheConfig>): void {
    this.config = { ...this.config, ...config };
    this.log('Config updated:', config);
  }

  /**
   * Log debug messages if enabled
   */
  private log(message: string, ...args: any[]): void {
    if (this.config.enableDebugLogging) {
      console.log(`[ImageCache] ${message}`, ...args);
    }
  }

  /**
   * Sanitize the cache key to create a valid filename
   */
  private sanitizeCacheKey(key: string): string {
    return key.replace(/[^a-zA-Z0-9]/g, '_');
  }

  /**
   * Get the local file path for a cache key
   */
  private getLocalFilePath(cacheKey: string): string {
    const sanitizedKey = this.sanitizeCacheKey(cacheKey);
    return `${this.cacheDirectory}${sanitizedKey}.jpg`;
  }

  /**
   * Load cache metadata from disk
   */
  private async loadCacheMetadata(): Promise<void> {
    if (this.metadataLoaded) return;

    try {
      await this.ensureCacheDirectory();
      const fileInfo = await getInfoAsync(this.metadataFile);
      if (fileInfo.exists) {
        const content = await readAsStringAsync(this.metadataFile);
        this.cacheMetadata = JSON.parse(content);
        this.log(`📋 Loaded metadata for ${Object.keys(this.cacheMetadata).length} images`);
      } else {
        this.log('📋 No metadata file found, starting fresh');
      }
    } catch (error) {
      console.warn('[ImageCache] Could not load metadata, starting fresh:', error);
      this.cacheMetadata = {};
    }
    this.metadataLoaded = true;
  }

  /**
   * Save cache metadata to disk
   */
  private async saveCacheMetadata(): Promise<void> {
    try {
      await this.ensureCacheDirectory();
      const content = JSON.stringify(this.cacheMetadata, null, 2);
      await writeAsStringAsync(this.metadataFile, content);
    } catch (error) {
      console.error('[ImageCache] Error saving metadata:', error);
    }
  }

  /**
   * Get total cache size in bytes
   */
  private getTotalCacheSize(): number {
    return Object.values(this.cacheMetadata).reduce((sum, item) => sum + item.size, 0);
  }

  /**
   * Evict images based on LRU policy to stay within size limit
   */
  private async evictIfNeeded(): Promise<void> {
    const maxSizeBytes = this.config.maxCacheSizeMB * 1024 * 1024;
    const currentSize = this.getTotalCacheSize();

    if (currentSize <= maxSizeBytes) {
      return;
    }

    this.log('Cache size exceeded, starting eviction...');

    // Sort by last accessed (oldest first) - TRUE LRU
    const sortedEntries = Object.entries(this.cacheMetadata).sort(
      ([, a], [, b]) => a.lastAccessed - b.lastAccessed
    );

    let sizeToFree = currentSize - maxSizeBytes;
    const itemsToDelete: string[] = [];

    for (const [cacheKey, metadata] of sortedEntries) {
      if (sizeToFree <= 0) break;

      itemsToDelete.push(cacheKey);
      sizeToFree -= metadata.size;
      this.config.onEviction(cacheKey, metadata.size);
    }

    // Delete evicted items
    for (const cacheKey of itemsToDelete) {
      await this.deleteCachedImage(cacheKey);
    }

    this.log(`Evicted ${itemsToDelete.length} images`);
  }

  /**
   * Remove stale images older than maxCacheAgeDays
   */
  private async removeStaleImages(): Promise<void> {
    const now = Date.now();
    const maxAge = this.config.maxCacheAgeDays * 24 * 60 * 60 * 1000;
    const staleKeys: string[] = [];

    for (const [cacheKey, metadata] of Object.entries(this.cacheMetadata)) {
      if (now - metadata.createdAt > maxAge) {
        staleKeys.push(cacheKey);
      }
    }

    if (staleKeys.length > 0) {
      this.log(`Removing ${staleKeys.length} stale images`);
      for (const key of staleKeys) {
        await this.deleteCachedImage(key);
      }
    }
  }

  /**
   * Ensure the cache directory exists
   */
  private async ensureCacheDirectory(): Promise<void> {
    const dirInfo = await getInfoAsync(this.cacheDirectory);
    if (!dirInfo.exists) {
      await makeDirectoryAsync(this.cacheDirectory, { intermediates: true });
    }
    await this.loadCacheMetadata();
    await this.removeStaleImages();
  }

  /**
   * Process the next item in the download queue
   */
  private processDownloadQueue(): void {
    if (this.downloadQueue.length === 0 || this.activeDownloads.size >= this.config.maxConcurrentDownloads) {
      return;
    }

    const nextDownload = this.downloadQueue.shift();
    if (!nextDownload) return;

    this.activeDownloads.add(nextDownload.key);

    nextDownload
      .execute()
      .then((result) => {
        nextDownload.resolve(result);
      })
      .catch((error) => {
        nextDownload.reject(error);
      })
      .finally(() => {
        this.activeDownloads.delete(nextDownload.key);
        this.processDownloadQueue(); // Process next item in queue
      });
  }

  /**
   * Queue a download with concurrency control
   */
  private async queueDownload(
    cacheKey: string,
    downloadFn: () => Promise<string | null>
  ): Promise<string | null> {
    // If under the concurrent limit, execute immediately
    if (this.activeDownloads.size < this.config.maxConcurrentDownloads) {
      this.activeDownloads.add(cacheKey);
      try {
        return await downloadFn();
      } finally {
        this.activeDownloads.delete(cacheKey);
        this.processDownloadQueue();
      }
    }

    // Otherwise, queue it
    return new Promise<string | null>((resolve, reject) => {
      this.downloadQueue.push({
        key: cacheKey,
        execute: downloadFn,
        resolve,
        reject,
      });
    });
  }

  /**
   * Check if an image is already cached locally
   * @param cacheKey - The unique identifier (e.g., S3 key like "trade_photo:9:abc123")
   * @returns The local file URI if cached, null otherwise
   */
  public async getCachedImage(cacheKey: string): Promise<string | null> {
    await this.loadCacheMetadata();

    // Check metadata first
    const metadata = this.cacheMetadata[cacheKey];
    if (metadata) {
      // Verify the file still exists
      const fileInfo = await getInfoAsync(metadata.filePath);
      if (fileInfo.exists) {
        // Update last accessed time (LRU tracking)
        metadata.lastAccessed = Date.now();
        await this.saveCacheMetadata();
        this.config.onCacheHit(cacheKey);
        return metadata.filePath;
      }
      // File was deleted, remove from metadata
      delete this.cacheMetadata[cacheKey];
      await this.saveCacheMetadata();
    }

    // Check file system as fallback
    const localPath = this.getLocalFilePath(cacheKey);
    try {
      const fileInfo = await getInfoAsync(localPath);
      if (fileInfo.exists) {
        // Add to metadata
        this.cacheMetadata[cacheKey] = {
          filePath: localPath,
          size: (fileInfo as any).size || 0,
          lastAccessed: Date.now(),
          createdAt: Date.now(),
        };
        await this.saveCacheMetadata();
        this.config.onCacheHit(cacheKey);
        return localPath;
      }
    } catch (error) {
      console.warn('[ImageCache] Error checking cached image:', error);
    }

    this.config.onCacheMiss(cacheKey);
    return null;
  }

  /**
   * Download and cache an image from a URL
   * @param url - The URL to download from (e.g., pre-signed S3 URL that expires)
   * @param cacheKey - The stable unique identifier (e.g., S3 key that NEVER changes)
   * @returns The local file URI if successful, null otherwise
   */
  public async downloadAndCacheImage(url: string, cacheKey: string): Promise<string | null> {
    this.log(`🔵 downloadAndCacheImage called for: ${cacheKey}`);

    // Check if already cached
    const existing = await this.getCachedImage(cacheKey);
    if (existing) {
      this.log(`✅ Already cached, returning: ${existing}`);
      return existing;
    }

    // Check if download is already in progress
    const pending = this.pendingDownloads.get(cacheKey);
    if (pending) {
      this.log(`⏳ Download already in progress for: ${cacheKey}`);
      return pending;
    }

    // Start download with concurrency control
    const downloadPromise = this.queueDownload(cacheKey, async () => {
      try {
        await this.ensureCacheDirectory();
        const localPath = this.getLocalFilePath(cacheKey);

        this.log(
          `⬇️ Starting download for: ${cacheKey} (active: ${this.activeDownloads.size}/${this.config.maxConcurrentDownloads})`
        );
        const downloadResult = await downloadAsync(url, localPath);

        if (downloadResult.status === 200) {
          this.log(`✅ Successfully cached: ${cacheKey}`);

          // Get file size
          const fileInfo = await getInfoAsync(localPath);
          const fileSize = (fileInfo as any).size || 0;

          // Add to metadata
          const now = Date.now();
          this.cacheMetadata[cacheKey] = {
            filePath: localPath,
            size: fileSize,
            lastAccessed: now,
            createdAt: now,
          };
          await this.saveCacheMetadata();

          // Evict old images if cache is too large
          await this.evictIfNeeded();

          return localPath;
        } else {
          console.warn(`[ImageCache] Download failed with status ${downloadResult.status}: ${cacheKey}`);
          // Clean up failed download
          await deleteAsync(localPath, { idempotent: true });
          return null;
        }
      } catch (error) {
        console.error(`[ImageCache] Error downloading image: ${cacheKey}`, error);
        return null;
      } finally {
        this.pendingDownloads.delete(cacheKey);
      }
    });

    this.pendingDownloads.set(cacheKey, downloadPromise);
    return downloadPromise;
  }

  /**
   * Get the image source - returns local cache if available, otherwise triggers download
   *
   * This is the main method you'll use in your components.
   *
   * @param url - The pre-signed S3 URL (expires every 15 minutes)
   * @param cacheKey - The stable identifier (S3 key - NEVER changes)
   * @returns The local file URI if cached, or the original URL if not cached yet
   *
   * @example
   * ```typescript
   * const imageUri = await getImageSource(
   *   trade.serviceImageUrl,  // Pre-signed URL (changes)
   *   trade.serviceImage      // S3 key (stable)
   * );
   * ```
   */
  public async getImageSource(
    url: string | undefined,
    cacheKey: string | undefined
  ): Promise<string | null> {
    if (!url || !cacheKey) {
      return url || null;
    }

    // Check if already cached
    const cached = await this.getCachedImage(cacheKey);
    if (cached) {
      return cached;
    }

    // Not cached - trigger download in background and return URL for now
    // The next time this is called, the cached version will be used
    this.downloadAndCacheImage(url, cacheKey).catch(() => {
      // Silently handle download errors
    });

    return url;
  }

  /**
   * Pre-cache multiple images in the background
   *
   * Useful for pre-loading images when the list is fetched.
   * Downloads images in batches with concurrency control.
   *
   * @param items - Array of { url, cacheKey } objects
   *
   * @example
   * ```typescript
   * await preCacheImages([
   *   { url: trade1.serviceImageUrl, cacheKey: trade1.serviceImage },
   *   { url: trade2.serviceImageUrl, cacheKey: trade2.serviceImage },
   * ]);
   * ```
   */
  public async preCacheImages(items: PreCacheItem[]): Promise<void> {
    const validItems = items.filter((item) => item.url && item.cacheKey);

    const CONCURRENCY_LIMIT = this.config.maxConcurrentDownloads;
    for (let i = 0; i < validItems.length; i += CONCURRENCY_LIMIT) {
      const batch = validItems.slice(i, i + CONCURRENCY_LIMIT);
      await Promise.all(batch.map((item) => this.downloadAndCacheImage(item.url!, item.cacheKey!)));
    }
  }

  /**
   * Clear the entire image cache
   *
   * Useful for:
   * - Freeing up storage space
   * - Logout (clear user-specific cached images)
   * - Settings option to clear cache
   */
  public async clearImageCache(): Promise<void> {
    try {
      const dirInfo = await getInfoAsync(this.cacheDirectory);
      if (dirInfo.exists) {
        await deleteAsync(this.cacheDirectory, { idempotent: true });
        this.cacheMetadata = {};
        await this.saveCacheMetadata();
        this.log('Cache cleared');
      }
    } catch (error) {
      console.error('[ImageCache] Error clearing cache:', error);
    }
  }

  /**
   * Get the size of the image cache in bytes
   */
  public async getCacheSize(): Promise<number> {
    await this.loadCacheMetadata();
    return this.getTotalCacheSize();
  }

  /**
   * Delete a specific cached image
   * @param cacheKey - The unique identifier of the image to delete
   */
  public async deleteCachedImage(cacheKey: string): Promise<void> {
    const metadata = this.cacheMetadata[cacheKey];
    if (metadata) {
      try {
        await deleteAsync(metadata.filePath, { idempotent: true });
        delete this.cacheMetadata[cacheKey];
        await this.saveCacheMetadata();
        this.log(`Deleted cached image: ${cacheKey}`);
      } catch (error) {
        console.error(`[ImageCache] Error deleting cached image: ${cacheKey}`, error);
      }
    }
  }

  /**
   * Get cache statistics
   */
  public async getCacheStats(): Promise<CacheStats> {
    await this.loadCacheMetadata();
    const entries = Object.values(this.cacheMetadata);
    const totalImages = entries.length;
    const totalSizeBytes = this.getTotalCacheSize();

    return {
      totalImages,
      totalSizeBytes,
      totalSizeMB: totalSizeBytes / (1024 * 1024),
      oldestImageDate: totalImages > 0 ? Math.min(...entries.map((e) => e.createdAt)) : 0,
      newestImageDate: totalImages > 0 ? Math.max(...entries.map((e) => e.createdAt)) : 0,
    };
  }
}

// Export singleton instance with default config
export const imageCacheService = new ImageCacheService();

// Export class for custom instances
export { ImageCacheService };
