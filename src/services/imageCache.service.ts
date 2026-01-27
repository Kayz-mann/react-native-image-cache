// Using legacy API from expo-file-system which provides documentDirectory and other utilities
import {
  documentDirectory,
  getInfoAsync,
  makeDirectoryAsync,
  downloadAsync,
  deleteAsync,
  writeAsStringAsync,
  readAsStringAsync,
  moveAsync,
} from 'expo-file-system/legacy';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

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

/**
 * CRITICAL: Default config optimized for Android to prevent OOM crashes
 * Based on production testing with apps experiencing 1.7GB memory usage
 */
const DEFAULT_CONFIG: Required<ImageCacheConfig> = {
  maxCacheSizeMB: 10, // CRITICAL: Reduced from 100 to 10 to prevent Android OOM
  maxCacheAgeDays: 1, // CRITICAL: Reduced from 30 to 1 to aggressively free memory
  maxConcurrentDownloads: 1, // CRITICAL: Reduced from 3 to 1 to prevent memory spikes
  enableCompression: false,
  compressionQuality: 0.85,
  onCacheHit: () => {},
  onCacheMiss: () => {},
  onEviction: () => {},
  enableDebugLogging: false, // CRITICAL: Disabled by default - logs consumed 1GB+ via Sentry breadcrumbs
};

class ImageCacheService implements IImageCacheService {
  private config: Required<ImageCacheConfig>;
  private cacheDirectory: string;
  private metadataFile: string;
  private cacheMetadata: CacheMetadata = {};
  private metadataLoaded = false;
  private directoryEnsured = false; // CRITICAL: Track directory state separately to avoid circular dependency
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
   * CRITICAL: Logs are disabled by default to prevent memory bloat from Sentry breadcrumbs
   */
  private log(message: string, ...args: any[]): void {
    // CRITICAL: Never log in production - caused 1GB+ memory usage via Sentry
    if (this.config.enableDebugLogging && __DEV__) {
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
   * Ensure cache directory exists (separate from metadata loading to avoid circular dependency)
   * CRITICAL: This must be called separately to prevent infinite recursion
   */
  private async ensureDirectory(): Promise<void> {
    if (this.directoryEnsured) return;

    try {
      const dirInfo = await getInfoAsync(this.cacheDirectory);
      if (!dirInfo.exists) {
        await makeDirectoryAsync(this.cacheDirectory, { intermediates: true });
      }
      this.directoryEnsured = true;
    } catch (error) {
      if (__DEV__) {
        console.error('[ImageCache] Error creating directory:', error);
      }
    }
  }

  /**
   * Load cache metadata from disk
   * CRITICAL: Separated from ensureCacheDirectory to avoid circular dependency
   */
  private async loadCacheMetadata(): Promise<void> {
    if (this.metadataLoaded) return;

    try {
      // Ensure directory first (without calling loadCacheMetadata again)
      await this.ensureDirectory();

      const fileInfo = await getInfoAsync(this.metadataFile);
      if (fileInfo.exists) {
        const content = await readAsStringAsync(this.metadataFile);
        this.cacheMetadata = JSON.parse(content);
        // Only log in dev mode to prevent memory bloat
        if (__DEV__) {
          this.log(`📋 Loaded ${Object.keys(this.cacheMetadata).length} cached images`);
        }
      }
    } catch (error) {
      if (__DEV__) {
        console.warn('[ImageCache] Could not load metadata:', error);
      }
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

  // ==========================================================================
  // MEMORY DEALLOCATION: LRU-based cache eviction to free disk space
  // ==========================================================================
  // This function implements Least Recently Used (LRU) eviction to keep the
  // disk cache size under maxCacheSizeMB (default: 10MB). When the cache
  // exceeds this limit, it automatically deletes the oldest accessed images.
  //
  // This is DISK deallocation, not RAM deallocation. For RAM deallocation,
  // apps should call ExpoImage.clearMemoryCache() in their components.
  //
  // Example: Cache at 12MB → Downloads 3MB image → Cache now 15MB
  //          → Evicts 5MB of least-used images → Cache back to 10MB
  //
  // Prevents: Disk storage exhaustion and cache bloat over time
  // ==========================================================================
  private async evictIfNeeded(): Promise<void> {
    const maxSizeBytes = this.config.maxCacheSizeMB * 1024 * 1024;
    const currentSize = this.getTotalCacheSize();

    if (currentSize <= maxSizeBytes) {
      return;
    }

    // CRITICAL: Removed log to prevent memory bloat

    // Sort by last accessed (oldest first) - TRUE LRU eviction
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

    // MEMORY DEALLOCATION: Delete evicted image files from disk
    for (const cacheKey of itemsToDelete) {
      await this.deleteCachedImage(cacheKey);
    }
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
      for (const key of staleKeys) {
        await this.deleteCachedImage(key);
      }
    }
  }

  /**
   * Ensure the cache directory exists and metadata is loaded
   * CRITICAL: This is the main entry point - use this instead of calling loadCacheMetadata directly
   */
  private async ensureCacheDirectory(): Promise<void> {
    await this.ensureDirectory();
    await this.loadCacheMetadata();
    // Only remove stale images occasionally, not on every call
    // This prevents excessive file system operations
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
    // CRITICAL: Removed console.logs - they were being captured by Sentry breadcrumbs causing 1GB+ memory bloat

    // Check if already cached
    const existing = await this.getCachedImage(cacheKey);
    if (existing) {
      return existing;
    }

    // Check if download is already in progress
    const pending = this.pendingDownloads.get(cacheKey);
    if (pending) {
      return pending;
    }

    // Start download with concurrency control
    const downloadPromise = this.queueDownload(cacheKey, async () => {
      try {
        await this.ensureCacheDirectory();
        const localPath = this.getLocalFilePath(cacheKey);

        // Download to temporary path first
        const tempPath = `${localPath}.tmp`;
        const downloadResult = await downloadAsync(url, tempPath);

        if (downloadResult.status === 200) {
          let finalPath = localPath;

          // Apply compression if enabled
          if (this.config.enableCompression) {
            try {
              const manipResult = await manipulateAsync(
                tempPath,
                [], // No transformations, just compression
                {
                  compress: this.config.compressionQuality,
                  format: SaveFormat.JPEG,
                }
              );

              // Move compressed image to final location
              await deleteAsync(localPath, { idempotent: true });
              await moveAsync({
                from: manipResult.uri,
                to: localPath,
              });
              finalPath = localPath;

              // Clean up temp file
              await deleteAsync(tempPath, { idempotent: true });
            } catch (compressionError) {
              // If compression fails, fall back to uncompressed
              if (__DEV__) {
                console.warn('[ImageCache] Compression failed, using original:', compressionError);
              }
              // Move temp file to final location
              await deleteAsync(localPath, { idempotent: true });
              await moveAsync({
                from: tempPath,
                to: localPath,
              });
            }
          } else {
            // No compression - move temp file to final location
            await deleteAsync(localPath, { idempotent: true });
            await moveAsync({
              from: tempPath,
              to: localPath,
            });
          }

          // Get file size
          const fileInfo = await getInfoAsync(finalPath);
          const fileSize = (fileInfo as any).size || 0;

          // Add to metadata
          const now = Date.now();
          this.cacheMetadata[cacheKey] = {
            filePath: finalPath,
            size: fileSize,
            lastAccessed: now,
            createdAt: now,
          };
          await this.saveCacheMetadata();

          // Evict old images if cache is too large
          await this.evictIfNeeded();

          return finalPath;
        } else {
          // CRITICAL: Only log errors in dev mode to prevent memory bloat
          if (__DEV__) {
            console.warn(`[ImageCache] Download failed: ${cacheKey}`);
          }
          // Clean up failed download
          await deleteAsync(localPath, { idempotent: true });
          return null;
        }
      } catch (error) {
        // CRITICAL: Only log errors in dev mode to prevent memory bloat
        if (__DEV__) {
          console.error(`[ImageCache] Error downloading: ${cacheKey}`);
        }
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

  // ==========================================================================
  // MEMORY DEALLOCATION: Complete cache cleanup
  // ==========================================================================
  // This function performs a complete cleanup of the disk cache by deleting:
  // 1. All cached image files from disk
  // 2. Cache metadata JSON file
  // 3. In-memory metadata structures
  //
  // Use cases:
  // - User logout (clear personalized content)
  // - Settings > Clear Cache option
  // - Storage management (free up disk space)
  // - Cache corruption recovery
  //
  // NOTE: This only clears disk cache. Apps should separately call
  // ExpoImage.clearMemoryCache() to free RAM if needed.
  // ==========================================================================
  public async clearImageCache(): Promise<void> {
    try {
      const dirInfo = await getInfoAsync(this.cacheDirectory);
      if (dirInfo.exists) {
        // MEMORY DEALLOCATION: Delete entire cache directory from disk
        await deleteAsync(this.cacheDirectory, { idempotent: true });

        // Reset in-memory state
        this.cacheMetadata = {};
        this.metadataLoaded = false;
        this.directoryEnsured = false;

        await this.saveCacheMetadata();
      }
    } catch (error) {
      // Silently handle errors to prevent memory bloat from logging
    }
  }

  /**
   * Get the size of the image cache in bytes
   */
  public async getCacheSize(): Promise<number> {
    await this.loadCacheMetadata();
    return this.getTotalCacheSize();
  }

  // ==========================================================================
  // MEMORY DEALLOCATION: Single image deletion
  // ==========================================================================
  // Deletes a specific cached image file from disk and removes its metadata.
  // Used by LRU eviction and manual cache management.
  //
  // This is a DISK operation. The decoded bitmap may still exist in RAM if
  // currently displayed. Apps should call ExpoImage.clearMemoryCache() to
  // also free RAM.
  // ==========================================================================
  public async deleteCachedImage(cacheKey: string): Promise<void> {
    const metadata = this.cacheMetadata[cacheKey];
    if (metadata) {
      try {
        // MEMORY DEALLOCATION: Delete image file from disk
        await deleteAsync(metadata.filePath, { idempotent: true });

        // Remove from in-memory metadata
        delete this.cacheMetadata[cacheKey];

        // Persist metadata changes
        await this.saveCacheMetadata();
      } catch (error) {
        // Silently handle errors to prevent memory bloat from logging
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
