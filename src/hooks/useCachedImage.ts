import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { imageCacheService } from '../services/imageCache.service';
import { emitImageUrlExpired } from '../events/imageEvents';

/**
 * Options for the useCachedImage hook
 */
export interface UseCachedImageOptions {
  /** The pre-signed URL from the API (e.g., S3 presigned URL that expires) */
  url: string | undefined;
  /** The stable cache key (e.g., S3 object key that NEVER changes) */
  cacheKey: string | undefined;
  /** Fallback URL if the main URL fails or is unavailable */
  fallbackUrl?: string;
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
 * Result returned by the useCachedImage hook
 */
export interface UseCachedImageResult {
  /** The image source URI - local cache if available, otherwise the URL */
  source: string | null;
  /** Whether the image is being downloaded/cached */
  isLoading: boolean;
  /** Whether the image is from local cache */
  isCached: boolean;
  /** Force refresh the image (re-download from URL) */
  refresh: () => Promise<void>;
  /** Whether an error occurred loading the image */
  hasError: boolean;
  /** Callback to handle image load errors (for URL expiration) */
  onError: () => void;
}

/**
 * Hook to get a cached image source with automatic URL expiration handling
 *
 * Automatically checks if the image is cached locally and returns the local path.
 * If not cached, triggers a background download and returns the URL for immediate display.
 * When URLs expire (403 errors), emits events so parent components can refresh data.
 *
 * The magic happens with the `cacheKey`:
 * - The `url` parameter changes every 15 minutes (S3 presigned URL expiration)
 * - The `cacheKey` NEVER changes (it's the S3 object key)
 * - We cache the image BYTES using the cacheKey, not the URL
 * - Next time the component renders with a new URL but same cacheKey, we use the cached bytes!
 *
 * @example
 * ```tsx
 * const { source, isCached, onError, hasError } = useCachedImage({
 *   url: trade.serviceImageUrl,      // Pre-signed URL (expires)
 *   cacheKey: trade.serviceImage,    // S3 key (stable)
 *   fallbackUrl: DEFAULT_IMAGE,
 *   itemId: trade.id,                // Optional: for event context
 *   imageSource: 'list',             // Optional: 'list' | 'detail' | 'unknown'
 *   onUrlExpired: refetchData,       // Optional: callback when URL expires
 * });
 *
 * return <Image source={{ uri: source }} onError={onError} />;
 * ```
 */
export function useCachedImage({
  url,
  cacheKey,
  fallbackUrl,
  itemId,
  imageSource = 'unknown',
  onUrlExpired,
  maxRetries = 1,
}: UseCachedImageOptions): UseCachedImageResult {
  /*
   * Initialize with URL if available - this prevents shimmer flashing on re-renders.
   * The URL will display immediately while we check the cache in the background.
   * If cached, we'll switch to the local path; if not, we stay on the URL.
   */
  const [source, setSource] = useState<string | null>(url || fallbackUrl || null);
  const [isLoading, setIsLoading] = useState(false);
  const [isCached, setIsCached] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  // Track the last URL we attempted to load for this cacheKey
  // This prevents redundant loads when component re-renders with same props
  const lastAttemptRef = useRef<{ cacheKey?: string; url?: string }>({});

  const loadImage = useCallback(async () => {
    if (!cacheKey) {
      setSource(url || fallbackUrl || null);
      setIsCached(false);
      return;
    }

    // Skip if we've already attempted to load this exact cacheKey + URL combo
    // But ONLY if we currently have a valid source (cached or remote)
    // This allows reload when user pulls to refresh with new URLs
    const hasValidSource = source && source !== fallbackUrl;
    const isSameAttempt =
      lastAttemptRef.current.cacheKey === cacheKey &&
      lastAttemptRef.current.url === url;

    if (isSameAttempt && hasValidSource) {
      return; // Already loaded this combo and have a valid display
    }

    // Set isLoading if we don't have a valid source yet
    if (!hasValidSource) {
      setIsLoading(true);
    }

    try {
      // First check if already cached
      const cached = await imageCacheService.getCachedImage(cacheKey);

      if (cached) {
        setSource(cached);
        setIsCached(true);
        lastAttemptRef.current = { cacheKey, url };
        setIsLoading(false);
        return;
      }

      // Not cached - use URL directly and download in background
      if (url) {
        // Set URL as source if not already set
        if (source !== url) {
          setSource(url);
        }
        setIsCached(false);
        lastAttemptRef.current = { cacheKey, url };

        // Download to local cache in background for next time
        try {
          const localPath = await imageCacheService.downloadAndCacheImage(url, cacheKey);

          if (localPath) {
            // Image downloaded successfully - update source to use cached version
            setSource(localPath);
            setIsCached(true);
            if (__DEV__) {
              console.log(`[useCachedImage] Cached image for ${cacheKey}`);
            }
          } else {
            // Download failed (likely 403 expired URL)
            if (__DEV__) {
              console.warn(`[useCachedImage] Failed to cache ${cacheKey}, continuing with URL`);
            }
          }
        } catch (downloadError) {
          // Download error - that's okay, we're already showing the URL
          if (__DEV__) {
            console.warn(`[useCachedImage] Error caching ${cacheKey}:`, downloadError);
          }
        }
      } else {
        setSource(fallbackUrl || null);
        setIsCached(false);
      }
    } catch (error) {
      if (__DEV__) {
        console.error(`[useCachedImage] Error for ${cacheKey}:`, error);
      }
      setSource(url || fallbackUrl || null); // Last resort
      setIsCached(false);
    } finally {
      setIsLoading(false);
    }
  }, [url, cacheKey, fallbackUrl, source]);

  useEffect(() => {
    loadImage();
  }, [loadImage]);

  const refresh = useCallback(async () => {
    if (cacheKey) {
      // Reset state
      lastAttemptRef.current = {};
      setHasError(false);
      setRetryCount(0);
      // Delete existing cache and re-download
      await imageCacheService.deleteCachedImage(cacheKey);
      await loadImage();
    }
  }, [cacheKey, loadImage]);

  /**
   * Handle image load errors (typically from expired pre-signed URLs)
   * This will:
   * 1. Emit a URL_EXPIRED event so screens can refresh their data
   * 2. Call the optional onUrlExpired callback
   * 3. Delete stale cached image and retry loading
   */
  const handleError = useCallback(async () => {
    // Only retry up to maxRetries times to avoid infinite loops
    if (hasError || retryCount >= maxRetries) {
      if (__DEV__) {
        console.warn('[useCachedImage] Max retries reached for', cacheKey);
      }
      return;
    }

    if (__DEV__) {
      console.log('[useCachedImage] Image load failed, refreshing URL for', cacheKey);
    }

    setHasError(true);
    setRetryCount((prev) => prev + 1);

    // Emit URL expired event so screens can refresh their data
    // This is debounced in the event emitter to prevent flooding
    if (cacheKey) {
      emitImageUrlExpired({
        cacheKey,
        itemId,
        source: imageSource,
      });
    }

    // Call the optional callback
    if (onUrlExpired) {
      onUrlExpired();
    }

    try {
      // Delete stale cached image if exists
      if (cacheKey) {
        await imageCacheService.deleteCachedImage(cacheKey);
      }

      // Wait a bit for any data refetch to complete
      await new Promise((resolve) => setTimeout(resolve, 500));

      // Reset lastAttemptRef to force reload with fresh URL
      lastAttemptRef.current = {};

      // Reset error state to allow retry
      setHasError(false);

      // Reload the image with fresh URL
      await loadImage();
    } catch (error) {
      if (__DEV__) {
        console.error('[useCachedImage] Error refreshing URL:', error);
      }
      // Keep error state to prevent further retries
    }
  }, [hasError, retryCount, maxRetries, cacheKey, itemId, imageSource, onUrlExpired, loadImage]);

  return {
    source,
    isLoading,
    isCached,
    refresh,
    hasError,
    onError: handleError,
  };
}

/**
 * Hook to pre-cache a list of images in the background
 *
 * Perfect for pre-loading images when you fetch a list of items from your API.
 * Downloads images in batches with concurrency control to prevent memory issues.
 *
 * @example
 * ```tsx
 * const trades = [...]; // List of trades from API
 *
 * usePreCacheImages(
 *   trades.map(trade => ({
 *     url: trade.serviceImageUrl,    // Pre-signed URL
 *     cacheKey: trade.serviceImage,  // S3 key
 *   }))
 * );
 * ```
 */
export function usePreCacheImages(
  items: Array<{ url: string | undefined; cacheKey: string | undefined }>
) {
  // Create a stable string key based on cache keys only
  // This prevents re-downloading when URLs change (but cacheKeys stay the same)
  const cacheKeysString = useMemo(
    () => items.map((i) => i.cacheKey || '').join('|'),
    [items]
  );

  useEffect(() => {
    if (items.length > 0) {
      // Pre-cache in background
      imageCacheService.preCacheImages(items).catch((error) => {
        if (__DEV__) {
          console.warn('[usePreCacheImages] Error pre-caching images:', error);
        }
      });
    }
  }, [cacheKeysString, items]);
}

/**
 * Hook to subscribe to image URL expiration events
 *
 * Use this in list/grid screens to automatically refetch data
 * when images fail to load due to expired pre-signed URLs.
 *
 * @example
 * ```tsx
 * import { useImageUrlExpiredListener } from '@kayzmann/react-native-image-cache';
 *
 * function MyListScreen() {
 *   const { refetch } = useQuery(['items'], fetchItems);
 *
 *   useImageUrlExpiredListener((payload) => {
 *     console.log('URL expired for:', payload.cacheKey);
 *     refetch();
 *   });
 *
 *   return <FlatList ... />;
 * }
 * ```
 */
export { subscribeToImageUrlExpired as useImageUrlExpiredListener } from '../events/imageEvents';
