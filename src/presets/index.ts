import type { ImageCacheConfig } from '../types';

/**
 * Default Preset
 *
 * Balanced configuration suitable for most applications.
 *
 * - Cache Size: 100 MB (stores ~100-200 images depending on size)
 * - Cache Age: 30 days (images older than 30 days are auto-deleted)
 * - Concurrent Downloads: 3 (prevents memory issues)
 * - Compression: Disabled (preserves original quality)
 */
export const defaultPreset: ImageCacheConfig = {
  maxCacheSizeMB: 100,
  maxCacheAgeDays: 30,
  maxConcurrentDownloads: 3,
  enableCompression: false,
  compressionQuality: 0.85,
  enableDebugLogging: __DEV__,
};

/**
 * Aggressive Preset
 *
 * Optimized for apps with limited storage or many images.
 * More frequent evictions to keep cache small.
 *
 * - Cache Size: 50 MB (stores ~50-100 images)
 * - Cache Age: 7 days (weekly cleanup)
 * - Concurrent Downloads: 2 (more conservative)
 * - Compression: Enabled at 70% quality (smaller files)
 *
 * Use when:
 * - Users have limited device storage
 * - App has thousands of images
 * - Bandwidth is cheap but storage is expensive
 */
export const aggressivePreset: ImageCacheConfig = {
  maxCacheSizeMB: 50,
  maxCacheAgeDays: 7,
  maxConcurrentDownloads: 2,
  enableCompression: true,
  compressionQuality: 0.7,
  enableDebugLogging: __DEV__,
};

/**
 * Conservative Preset
 *
 * Optimized for apps where storage is plentiful and you want
 * maximum cache hits. Keeps images longer with larger cache.
 *
 * - Cache Size: 200 MB (stores ~200-400 images)
 * - Cache Age: 90 days (quarterly cleanup)
 * - Concurrent Downloads: 5 (faster bulk downloads)
 * - Compression: Disabled (maximum quality)
 *
 * Use when:
 * - Device has plenty of storage
 * - Minimizing S3 requests is priority (cost savings)
 * - Images don't change frequently
 * - Offline experience is critical
 */
export const conservativePreset: ImageCacheConfig = {
  maxCacheSizeMB: 200,
  maxCacheAgeDays: 90,
  maxConcurrentDownloads: 5,
  enableCompression: false,
  compressionQuality: 0.95,
  enableDebugLogging: __DEV__,
};

/**
 * Minimal Preset
 *
 * Bare minimum caching for apps with strict storage constraints
 * or frequently changing images.
 *
 * - Cache Size: 25 MB (stores ~25-50 images)
 * - Cache Age: 3 days (frequent cleanup)
 * - Concurrent Downloads: 2 (minimal memory usage)
 * - Compression: Enabled at 75% quality
 *
 * Use when:
 * - Very limited device storage
 * - Images change frequently
 * - Cache is just for session persistence
 */
export const minimalPreset: ImageCacheConfig = {
  maxCacheSizeMB: 25,
  maxCacheAgeDays: 3,
  maxConcurrentDownloads: 2,
  enableCompression: true,
  compressionQuality: 0.75,
  enableDebugLogging: __DEV__,
};

/**
 * Instagram-like Preset
 *
 * Optimized to mimic Instagram's aggressive caching behavior.
 * Large cache, long retention, optimized for scrolling feeds.
 *
 * - Cache Size: 300 MB (stores ~300-600 images)
 * - Cache Age: 60 days (bi-monthly cleanup)
 * - Concurrent Downloads: 6 (fast feed loading)
 * - Compression: Enabled at 85% quality (good balance)
 *
 * Use when:
 * - Building a social media app
 * - Users scroll through many images
 * - Offline browsing is important
 * - Re-downloads would hurt UX significantly
 */
export const instagramLikePreset: ImageCacheConfig = {
  maxCacheSizeMB: 300,
  maxCacheAgeDays: 60,
  maxConcurrentDownloads: 6,
  enableCompression: true,
  compressionQuality: 0.85,
  enableDebugLogging: __DEV__,
};

/**
 * E-commerce Preset
 *
 * Optimized for e-commerce apps (product images, marketplace).
 * Medium cache with quality focus.
 *
 * - Cache Size: 150 MB (stores ~150-300 product images)
 * - Cache Age: 45 days (monthly+ retention)
 * - Concurrent Downloads: 4 (balanced)
 * - Compression: Disabled (quality matters for product photos)
 *
 * Use when:
 * - Building a marketplace or e-commerce app
 * - Product image quality is crucial
 * - Users browse many products
 */
export const ecommercePreset: ImageCacheConfig = {
  maxCacheSizeMB: 150,
  maxCacheAgeDays: 45,
  maxConcurrentDownloads: 4,
  enableCompression: false,
  compressionQuality: 0.9,
  enableDebugLogging: __DEV__,
};
