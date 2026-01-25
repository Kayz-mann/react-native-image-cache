# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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

- Image compression support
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
