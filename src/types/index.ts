/**
 * Configuration options for the image cache service
 */
export interface ImageCacheConfig {
  /** Maximum cache size in megabytes (default: 100) */
  maxCacheSizeMB?: number;
  /** Maximum age of cached images in days before considered stale (default: 30) */
  maxCacheAgeDays?: number;
  /** Maximum number of concurrent downloads to prevent memory issues (default: 3) */
  maxConcurrentDownloads?: number;
  /** Enable image compression (default: false) */
  enableCompression?: boolean;
  /** Compression quality (0.0 - 1.0, default: 0.85) */
  compressionQuality?: number;
  /** Callback when an image is successfully cached */
  onCacheHit?: (cacheKey: string) => void;
  /** Callback when an image is not found in cache */
  onCacheMiss?: (cacheKey: string) => void;
  /** Callback when cache eviction occurs */
  onEviction?: (cacheKey: string, size: number) => void;
  /** Enable debug logging (default: false in production, true in dev) */
  enableDebugLogging?: boolean;
}

/**
 * Metadata for a cached image
 */
export interface CacheMetadata {
  [cacheKey: string]: {
    /** Local file path where the image is stored */
    filePath: string;
    /** File size in bytes */
    size: number;
    /** Last time this image was accessed (timestamp) */
    lastAccessed: number;
    /** When this image was first cached (timestamp) */
    createdAt: number;
  };
}

/**
 * Item to pre-cache
 */
export interface PreCacheItem {
  /** The URL to download from (e.g., pre-signed S3 URL) */
  url: string | undefined;
  /** The stable cache key (e.g., S3 object key) */
  cacheKey: string | undefined;
}

/**
 * Cache statistics
 */
export interface CacheStats {
  /** Total number of cached images */
  totalImages: number;
  /** Total cache size in bytes */
  totalSizeBytes: number;
  /** Total cache size in megabytes */
  totalSizeMB: number;
  /** Oldest cached image timestamp */
  oldestImageDate: number;
  /** Newest cached image timestamp */
  newestImageDate: number;
}

/**
 * Image cache service interface
 */
export interface IImageCacheService {
  /** Get a cached image if available */
  getCachedImage(cacheKey: string): Promise<string | null>;

  /** Download and cache an image from a URL */
  downloadAndCacheImage(url: string, cacheKey: string): Promise<string | null>;

  /** Get image source - returns cached version or triggers download */
  getImageSource(url: string | undefined, cacheKey: string | undefined): Promise<string | null>;

  /** Pre-cache multiple images in the background */
  preCacheImages(items: PreCacheItem[]): Promise<void>;

  /** Clear the entire image cache */
  clearImageCache(): Promise<void>;

  /** Get the total cache size in bytes */
  getCacheSize(): Promise<number>;

  /** Delete a specific cached image */
  deleteCachedImage(cacheKey: string): Promise<void>;

  /** Get cache statistics */
  getCacheStats(): Promise<CacheStats>;

  /** Update cache configuration */
  updateConfig(config: Partial<ImageCacheConfig>): void;
}

// ============================================================================
// URL Expiration Event Types
// ============================================================================

/**
 * Payload emitted when a pre-signed URL expires
 */
export interface ImageUrlExpiredPayload {
  /** The stable cache key that failed to load */
  cacheKey: string;
  /** Optional identifier (e.g., item ID) for context */
  itemId?: string | number;
  /** Source context - helps identify where the image was displayed */
  source: 'list' | 'detail' | 'unknown';
  /** Timestamp when the error occurred */
  timestamp: number;
}

/**
 * Configuration for the image events system
 */
export interface ImageEventsConfig {
  /** Debounce time in milliseconds (default: 5000) */
  debounceMs?: number;
  /** Enable debug logging (default: false in production) */
  enableDebugLogging?: boolean;
}

/**
 * Source context for images - used to identify where the image is displayed
 */
export type ImageSourceContext = 'list' | 'detail' | 'unknown';
