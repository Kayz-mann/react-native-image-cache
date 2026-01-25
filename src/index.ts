/**
 * @kayzmann/react-native-image-cache
 *
 * Production-ready image caching for React Native apps.
 * Solves the pain point of S3 presigned URL expiration with true LRU eviction.
 *
 * @author Kayode (kayzmann)
 * @license MIT
 */

// Core service
export { imageCacheService, ImageCacheService } from './services/imageCache.service';

// React hooks
export { useCachedImage, usePreCacheImages } from './hooks/useCachedImage';

// React components
export { CachedImage } from './components/CachedImage';
export { ImageWithShimmer } from './components/ImageWithShimmer';

// Presets
export {
  defaultPreset,
  aggressivePreset,
  conservativePreset,
  minimalPreset,
  instagramLikePreset,
  ecommercePreset,
} from './presets';

// TypeScript types
export type {
  ImageCacheConfig,
  CacheMetadata,
  PreCacheItem,
  CacheStats,
  IImageCacheService,
} from './types';
