# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.2.0] - 2026-02-05

### Added

- **URL Expiration Event System**: Automatic detection and notification when pre-signed URLs expire
  - `subscribeToImageUrlExpired()` - Subscribe to URL expiration events
  - `emitImageUrlExpired()` - Manually emit expiration events
  - `configureImageEvents()` - Configure debounce timing and debug logging
  - `IMAGE_EVENTS` constant for event names
- **New CachedImage Props**:
  - `itemId` - Optional identifier for event context
  - `imageSource` - Context identifier ('list' | 'detail' | 'unknown')
  - `onUrlExpired` - Callback when URL expires
  - `maxRetries` - Maximum retry attempts for failed loads
- **New useCachedImage Returns**:
  - `hasError` - Boolean indicating if an error occurred
  - `onError` - Callback to handle image load errors
- **New Hook**: `useImageUrlExpiredListener` - React hook for subscribing to expiration events
- **New Types**:
  - `ImageUrlExpiredPayload` - Event payload type
  - `ImageEventsConfig` - Event configuration type
  - `ImageSourceContext` - Source context type

### Changed

- `useCachedImage` now accepts additional options: `itemId`, `imageSource`, `onUrlExpired`, `maxRetries`
- `ImageWithShimmer` now accepts `onError` prop for error handling
- Updated README with URL expiration handling documentation

### How It Works

When an image fails to load (403 Forbidden from expired pre-signed URL):
1. The `CachedImage` component detects the error
2. Emits a debounced `URL_EXPIRED` event (prevents flooding)
3. Parent components can subscribe and refetch data
4. Fresh URLs are received from the backend
5. Images reload automatically

---

## [1.1.0] - 2026-01-27

### Added

- **Image Compression Support**: Implemented JPEG compression using `expo-image-manipulator`
  - Configurable via `enableCompression` option (default: `false`)
  - Quality control via `compressionQuality` option (0.0 - 1.0, default: 0.85)
  - Automatic fallback to uncompressed if compression fails
  - Downloads to temporary file first, then compresses before final storage
- Added `expo-image-manipulator` as peer dependency

### Changed

- Updated README documentation to accurately describe lossy JPEG compression (previously incorrectly stated as "lossless")
- Updated installation instructions to include `expo-image-manipulator`
- Enhanced configuration examples to show compression options

### Fixed

- Compression config options (`enableCompression`, `compressionQuality`) now actually functional (were previously defined but not implemented)

## [1.0.0] - 2026-01-25

### Added

- Initial release of `@kayzmann/react-native-image-cache`
- Core `ImageCacheService` with LRU eviction policy
- Support for S3 presigned URL caching (caches bytes, not URLs)
- `CachedImage` component with shimmer loading effect
- `ImageWithShimmer` component for custom implementations
- `useCachedImage` hook for programmatic control
- `usePreCacheImages` hook for background pre-caching
- Configuration presets:
  - `defaultPreset` - Balanced for most apps
  - `aggressivePreset` - Limited storage optimization
  - `conservativePreset` - Maximum cache hits
  - `minimalPreset` - Bare minimum caching
  - `instagramLikePreset` - Social media optimization
  - `ecommercePreset` - Product image optimization
- Automatic cache eviction when size limit exceeded
- Stale image removal (configurable age)
- Concurrent download limiting
- TypeScript type definitions
- Comprehensive documentation and examples
- MIT License

### Features

- **True LRU Eviction**: Tracks `lastAccessed` timestamp, evicts least recently used images
- **Persistent Storage**: Images survive app restarts
- **Offline Support**: Cached images work without network
- **Auto Management**: No manual cleanup needed
- **Instagram-like UX**: Shows cached images instantly
- **S3 Optimized**: Handles expiring presigned URLs correctly
- **Configurable**: Extensive configuration options with sensible defaults
- **Production Ready**: Battle-tested in real production app (TradeBay)

### Documentation

- Comprehensive README with problem statement and solution
- 4 usage examples (Basic, List, Custom Config, Hook)
- Contributing guide
- Publishing guide
- API reference

## [Unreleased]

### Planned

- React Native New Architecture (Fabric) support
- Additional preset configurations
- Unit tests
- Performance benchmarks
- React Native Web support (optional)

---

**Legend:**
- `Added` - New features
- `Changed` - Changes in existing functionality
- `Deprecated` - Soon-to-be removed features
- `Removed` - Removed features
- `Fixed` - Bug fixes
- `Security` - Security fixes
