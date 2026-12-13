import { DeviceEventEmitter } from 'react-native';

/**
 * Image Events - Event emitter for image-related events
 *
 * Primary use case: Pre-signed S3 URLs expire after a configured time (typically 15 minutes).
 * When an image fails to load due to URL expiration (403 error), this event system notifies
 * the relevant screens to refresh their data and get fresh URLs.
 *
 * @example
 * ```tsx
 * // In your list screen, subscribe to URL expiration events:
 * useEffect(() => {
 *   const unsubscribe = subscribeToImageUrlExpired((payload) => {
 *     console.log('URL expired for:', payload.cacheKey);
 *     // Refetch your data to get fresh pre-signed URLs
 *     refetchData();
 *   });
 *   return unsubscribe;
 * }, [refetchData]);
 * ```
 */

export const IMAGE_EVENTS = {
  URL_EXPIRED: 'rn-image-cache:url_expired',
} as const;

export type ImageEventType = (typeof IMAGE_EVENTS)[keyof typeof IMAGE_EVENTS];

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
 * Configuration for the event emitter
 */
export interface ImageEventsConfig {
  /** Debounce time in milliseconds (default: 5000) */
  debounceMs?: number;
  /** Enable debug logging (default: false in production) */
  enableDebugLogging?: boolean;
}

// Default configuration
let config: ImageEventsConfig = {
  debounceMs: 5000,
  enableDebugLogging: __DEV__,
};

// Debounce mechanism to prevent multiple refreshes in quick succession
let lastEmitTime = 0;

/**
 * Configure the image events system
 */
export const configureImageEvents = (newConfig: Partial<ImageEventsConfig>) => {
  config = { ...config, ...newConfig };
};

/**
 * Emit an image URL expired event
 * Debounced to prevent flooding with events when multiple images fail simultaneously
 *
 * @param payload - Information about the expired URL
 */
export const emitImageUrlExpired = (
  payload: Omit<ImageUrlExpiredPayload, 'timestamp'>
) => {
  const now = Date.now();
  const debounceMs = config.debounceMs ?? 5000;

  if (now - lastEmitTime < debounceMs) {
    if (config.enableDebugLogging) {
      console.log('[ImageEvents] Debounced URL_EXPIRED event for:', payload.cacheKey);
    }
    return;
  }

  lastEmitTime = now;

  const fullPayload: ImageUrlExpiredPayload = {
    ...payload,
    timestamp: now,
  };

  if (config.enableDebugLogging) {
    console.log('[ImageEvents] Emitting URL_EXPIRED:', fullPayload);
  }

  DeviceEventEmitter.emit(IMAGE_EVENTS.URL_EXPIRED, fullPayload);
};

/**
 * Subscribe to image URL expired events
 *
 * @param callback - Function to call when a URL expires
 * @returns Cleanup function to remove the listener
 *
 * @example
 * ```tsx
 * useEffect(() => {
 *   const unsubscribe = subscribeToImageUrlExpired((payload) => {
 *     // Handle the expired URL - typically refetch data
 *     refetchTrades();
 *   });
 *   return unsubscribe;
 * }, [refetchTrades]);
 * ```
 */
export const subscribeToImageUrlExpired = (
  callback: (payload: ImageUrlExpiredPayload) => void
): (() => void) => {
  const subscription = DeviceEventEmitter.addListener(
    IMAGE_EVENTS.URL_EXPIRED,
    callback
  );
  return () => subscription.remove();
};

/**
 * Hook-friendly version for subscribing to URL expiration events
 *
 * @example
 * ```tsx
 * import { useImageUrlExpiredListener } from '@kayzmann/react-native-image-cache';
 *
 * function MyListScreen() {
 *   const { refetch } = useQuery(['items'], fetchItems);
 *
 *   useImageUrlExpiredListener(() => {
 *     refetch();
 *   });
 *
 *   return <FlatList ... />;
 * }
 * ```
 */
export const useImageUrlExpiredListener = (
  callback: (payload: ImageUrlExpiredPayload) => void
) => {
  // Note: This is a simple implementation. In the actual hook file,
  // we'll use useEffect for proper cleanup.
  return subscribeToImageUrlExpired(callback);
};
