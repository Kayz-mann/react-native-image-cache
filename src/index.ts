/**
 * @kayzmann/react-native-image-cache
 *
 * Production-ready image caching for React Native apps.
 * Solves the pain point of S3 presigned URL expiration with true LRU eviction.
 *
 * Features:
 * - Automatic local caching using stable cache keys
 * - URL expiration detection and event emission
 * - Debounced refresh events to prevent flooding
 * - Pre-caching support for lists
 * - LRU eviction with configurable limits
 *
 * @author Kayode (kayzmann)
 * @license MIT
 */

// Core service
export { imageCacheService, ImageCacheService } from './services/imageCache.service';

// React hooks
export {
  useCachedImage,
  usePreCacheImages,
  useImageUrlExpiredListener,
} from './hooks/useCachedImage';

// React components
export { CachedImage } from './components/CachedImage';
export { ImageWithShimmer } from './components/ImageWithShimmer';

// URL Expiration Events
export {
  IMAGE_EVENTS,
  emitImageUrlExpired,
  subscribeToImageUrlExpired,
  configureImageEvents,
} from './events/imageEvents';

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
  ImageUrlExpiredPayload,
  ImageEventsConfig,
  ImageSourceContext,
} from './types';
