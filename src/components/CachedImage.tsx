import React from 'react';
import { View, StyleProp, ImageStyle, ViewStyle } from 'react-native';
import { ImageWithShimmer } from './ImageWithShimmer';
import { useCachedImage } from '../hooks/useCachedImage';
import { ImageContentFit } from 'expo-image';

interface CachedImageProps {
  /** The pre-signed URL from the API (e.g., S3 presigned URL that expires) */
  url: string | undefined;
  /** The stable cache key (e.g., S3 object key - used to identify the cached file) */
  cacheKey: string | undefined;
  /** Fallback URL if the main URL fails or is unavailable */
  fallbackUrl?: string;
  /** Style for the image */
  style?: StyleProp<ImageStyle>;
  /** Container style */
  containerStyle?: StyleProp<ViewStyle>;
  /** NativeWind className */
  className?: string;
  /** Image resize mode */
  resizeMode?: ImageContentFit;
  /** Accessibility label */
  alt?: string;
  /** Custom fallback component to render when no source is available */
  fallbackComponent?: React.ReactNode;
  /** Custom shimmer colors */
  shimmerColors?: [string, string, string];
  /** Custom background color */
  backgroundColor?: string;
  /** Optional item ID for context when emitting expiration events */
  itemId?: string | number;
  /** Source context - 'list' for lists, 'detail' for detail views */
  imageSource?: 'list' | 'detail' | 'unknown';
  /** Callback when URL expires and refresh is needed */
  onUrlExpired?: () => void;
  /** Maximum retry attempts for failed loads (default: 1) */
  maxRetries?: number;
}

/**
 * CachedImage Component
 *
 * Displays an image with automatic local caching and URL expiration handling.
 *
 * ## How It Solves The S3 Presigned URL Problem:
 *
 * Traditional approach (BROKEN):
 * - Store the presigned URL in cache
 * - After 15 minutes, URL expires
 * - Image fails to load even though we "cached" it
 *
 * Our approach (WORKS):
 * 1. Download the image BYTES from the presigned URL
 * 2. Save to disk using the STABLE cacheKey (S3 object key)
 * 3. Next time: Check if cacheKey exists in cache
 * 4. If YES: Use cached bytes (even with new presigned URL)
 * 5. If NO: Download from new presigned URL and cache
 *
 * ## URL Expiration Handling (NEW):
 * When a pre-signed URL expires (403 error), the component:
 * 1. Emits a `URL_EXPIRED` event (debounced to prevent flooding)
 * 2. Calls the optional `onUrlExpired` callback
 * 3. Parent components can listen and refetch data to get fresh URLs
 *
 * ## Flow:
 * 1. Check if image is cached locally (using cacheKey)
 * 2. If cached: Display local file instantly
 * 3. If not cached: Display from URL and download in background
 * 4. If URL fails: Emit event and retry with fresh URL after data refetch
 *
 * ## Example:
 * ```tsx
 * // Your API returns:
 * const trade = {
 *   serviceImage: "trade_photo:9:aad6a00c7dfe5175",  // STABLE - never changes
 *   serviceImageUrl: "https://s3.amazonaws.com/...?X-Amz-Expires=900"  // EXPIRES in 15 min
 * };
 *
 * // Use it like this:
 * <CachedImage
 *   url={trade.serviceImageUrl}      // Expires every 15 min
 *   cacheKey={trade.serviceImage}    // Never changes
 *   fallbackUrl={DEFAULT_PLACEHOLDER}
 *   className="w-16 h-16 rounded-lg"
 *   itemId={trade.id}                // For event context
 *   imageSource="list"               // 'list' | 'detail' | 'unknown'
 *   onUrlExpired={refetchData}       // Optional callback
 * />
 *
 * // First render: Downloads from serviceImageUrl, caches as "trade_photo_9_aad6a00c7dfe5175.jpg"
 * // 20 minutes later (URL expired): Uses cached file, ignores expired URL
 * // Even offline: Shows cached image!
 * ```
 *
 * ## Listening for URL Expiration in List Screens:
 * ```tsx
 * import { subscribeToImageUrlExpired } from '@kayzmann/react-native-image-cache';
 *
 * useEffect(() => {
 *   const unsubscribe = subscribeToImageUrlExpired((payload) => {
 *     console.log('URL expired:', payload.cacheKey);
 *     refetchTrades(); // Get fresh pre-signed URLs
 *   });
 *   return unsubscribe;
 * }, [refetchTrades]);
 * ```
 */
export const CachedImage: React.FC<CachedImageProps> = React.memo(
  ({
    url,
    cacheKey,
    fallbackUrl,
    style,
    containerStyle,
    className,
    resizeMode = 'cover',
    alt,
    fallbackComponent,
    shimmerColors,
    backgroundColor,
    itemId,
    imageSource = 'unknown',
    onUrlExpired,
    maxRetries = 1,
  }) => {
    const { source, isCached, onError } = useCachedImage({
      url,
      cacheKey,
      fallbackUrl,
      itemId,
      imageSource,
      onUrlExpired,
      maxRetries,
    });

    // If no source available, show custom fallback or empty view
    if (!source) {
      if (fallbackComponent) {
        return <>{fallbackComponent}</>;
      }
      return <View style={[containerStyle, style]} className={className} />;
    }

    return (
      <ImageWithShimmer
        source={{ uri: source }}
        fallbacks={fallbackUrl ? [{ uri: fallbackUrl }] : []}
        style={style}
        containerStyle={containerStyle}
        className={className}
        resizeMode={resizeMode}
        alt={alt}
        // Use disk caching for local files, memory-disk for remote
        cachePolicy={isCached ? 'disk' : 'memory-disk'}
        // Always use the stable cacheKey for expo-image's internal cache
        cacheKey={cacheKey}
        shimmerColors={shimmerColors}
        backgroundColor={backgroundColor}
        // Handle image load errors (e.g., expired pre-signed URLs)
        onError={onError}
      />
    );
  }
);
