import { useState, useEffect, useCallback, useMemo } from 'react';
import { imageCacheService } from '../services/imageCache.service';

interface UseCachedImageOptions {
  /** The pre-signed URL from the API (e.g., S3 presigned URL that expires) */
  url: string | undefined;
  /** The stable cache key (e.g., S3 object key that NEVER changes) */
  cacheKey: string | undefined;
  /** Fallback URL if the main URL fails or is unavailable */
  fallbackUrl?: string;
}

interface UseCachedImageResult {
  /** The image source URI - local cache if available, otherwise the URL */
  source: string | null;
  /** Whether the image is being downloaded/cached */
  isLoading: boolean;
  /** Whether the image is from local cache */
  isCached: boolean;
  /** Force refresh the image (re-download from URL) */
  refresh: () => Promise<void>;
}

/**
 * Hook to get a cached image source
 *
 * Automatically checks if the image is cached locally and returns the local path.
 * If not cached, triggers a background download and returns the URL for immediate display.
 *
 * The magic happens with the `cacheKey`:
 * - The `url` parameter changes every 15 minutes (S3 presigned URL expiration)
 * - The `cacheKey` NEVER changes (it's the S3 object key)
 * - We cache the image BYTES using the cacheKey, not the URL
 * - Next time the component renders with a new URL but same cacheKey, we use the cached bytes!
 *
 * @example
 * ```tsx
 * const { source, isCached } = useCachedImage({
 *   url: trade.serviceImageUrl,      // Pre-signed URL (expires)
 *   cacheKey: trade.serviceImage,    // S3 key (stable)
 *   fallbackUrl: DEFAULT_IMAGE,
 * });
 *
 * return <Image source={{ uri: source }} />;
 * ```
 */
export function useCachedImage({
  url,
  cacheKey,
  fallbackUrl,
}: UseCachedImageOptions): UseCachedImageResult {
  const [source, setSource] = useState<string | null>(url || fallbackUrl || null);
  const [isLoading, setIsLoading] = useState(false);
  const [isCached, setIsCached] = useState(false);

  const loadImage = useCallback(async () => {
    if (!cacheKey) {
      setSource(url || fallbackUrl || null);
      setIsCached(false);
      return;
    }

    setIsLoading(true);

    try {
      // First check if already cached
      const cached = await imageCacheService.getCachedImage(cacheKey);

      if (cached) {
        setSource(cached);
        setIsCached(true);
        setIsLoading(false);
        return;
      }

      // Not cached - try to download
      if (url) {
        // Show fallback immediately while we attempt download
        // This prevents showing shimmer for expired URLs
        if (fallbackUrl) {
          setSource(fallbackUrl);
        }

        // Download (will check cache again internally and skip if already downloading)
        try {
          const localPath = await imageCacheService.downloadAndCacheImage(url, cacheKey);

          if (localPath) {
            // Use the cached local path
            setSource(localPath);
            setIsCached(true);
          } else {
            // Download failed (likely 403 expired URL)
            // Check if we have an old cached version we can fall back to
            const staleCache = await imageCacheService.getCachedImage(cacheKey);

            if (staleCache) {
              setSource(staleCache);
              setIsCached(true);
            } else if (fallbackUrl) {
              setSource(fallbackUrl);
              setIsCached(false);
            } else {
              // Try the URL anyway as last resort
              setSource(url);
              setIsCached(false);
            }
          }
        } catch (downloadError) {
          // Only log actual errors in production
          if (__DEV__) {
            console.error(`[useCachedImage] Download error for ${cacheKey}:`, downloadError);
          }

          // Check for stale cache on error too
          const staleCache = await imageCacheService.getCachedImage(cacheKey);
          if (staleCache) {
            setSource(staleCache);
            setIsCached(true);
          } else if (fallbackUrl) {
            setSource(fallbackUrl);
            setIsCached(false);
          } else {
            setSource(url);
            setIsCached(false);
          }
        }
      } else {
        setSource(fallbackUrl || null);
        setIsCached(false);
      }
    } catch (error) {
      // Only log actual errors in production
      if (__DEV__) {
        console.error(`[useCachedImage] Error for ${cacheKey}:`, error);
      }
      setSource(url || fallbackUrl || null);
      setIsCached(false);
    } finally {
      setIsLoading(false);
    }
  }, [url, cacheKey, fallbackUrl]);

  useEffect(() => {
    loadImage();
  }, [loadImage]);

  const refresh = useCallback(async () => {
    if (cacheKey) {
      // Delete existing cache and re-download
      await imageCacheService.deleteCachedImage(cacheKey);
      await loadImage();
    }
  }, [cacheKey, loadImage]);

  return {
    source,
    isLoading,
    isCached,
    refresh,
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
  const cacheKeysString = useMemo(() => items.map((i) => i.cacheKey || '').join('|'), [items]);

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
