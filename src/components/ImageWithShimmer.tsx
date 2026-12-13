import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, ImageStyle, StyleProp, ViewStyle } from 'react-native';
import { Image, ImageContentFit } from 'expo-image';

interface ImageWithShimmerProps {
  source: { uri: string } | number;
  fallbacks?: ({ uri: string } | number)[];
  style?: StyleProp<ImageStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  resizeMode?: ImageContentFit;
  className?: string; // For NativeWind support
  alt?: string;
  cachePolicy?: 'none' | 'disk' | 'memory' | 'memory-disk';
  cacheKey?: string; // Stable key for caching (e.g., S3 file key)
  shimmerColors?: [string, string, string]; // Custom shimmer gradient colors
  backgroundColor?: string; // Custom background color
  /** Callback when all image sources fail to load (including fallbacks) */
  onError?: () => void;
}

/**
 * Image with Shimmer Loading Effect
 *
 * Displays an image with an animated shimmer effect while loading.
 * Supports fallback images if the primary source fails to load.
 *
 * @example
 * ```tsx
 * <ImageWithShimmer
 *   source={{ uri: imageUrl }}
 *   fallbacks={[{ uri: fallbackUrl }]}
 *   cacheKey="stable-cache-key"
 *   style={{ width: 100, height: 100 }}
 * />
 * ```
 */
export const ImageWithShimmer: React.FC<ImageWithShimmerProps> = React.memo(
  ({
    source,
    fallbacks = [],
    style,
    containerStyle,
    resizeMode = 'cover',
    className,
    alt,
    cachePolicy = 'memory-disk', // Cache to memory + disk for fastest access
    cacheKey,
    shimmerColors = ['#E5E7EB', '#F3F4F6', '#E5E7EB'],
    backgroundColor = '#E5E7EB',
    onError: onErrorProp,
  }) => {
    const [isLoading, setIsLoading] = useState(true);
    const [currentSource, setCurrentSource] = useState(source);
    const [fallbackIndex, setFallbackIndex] = useState(-1);
    const shimmerAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
      setCurrentSource(source);
      setFallbackIndex(-1);
      setIsLoading(true);
    }, [source]);

    useEffect(() => {
      let animation: Animated.CompositeAnimation;

      if (isLoading) {
        animation = Animated.loop(
          Animated.sequence([
            Animated.timing(shimmerAnim, {
              toValue: 1,
              duration: 1000,
              useNativeDriver: true,
            }),
            Animated.timing(shimmerAnim, {
              toValue: 0,
              duration: 0,
              useNativeDriver: true,
            }),
          ])
        );
        animation.start();
      }

      return () => {
        if (animation) {
          animation.stop();
        }
      };
    }, [isLoading, shimmerAnim]);

    const handleError = () => {
      if (fallbackIndex < fallbacks.length - 1) {
        const nextIndex = fallbackIndex + 1;
        setFallbackIndex(nextIndex);
        setCurrentSource(fallbacks[nextIndex]);
        setIsLoading(true); // Ensure shimmer continues or restarts for new source
      } else {
        setIsLoading(false); // All sources failed
        if (__DEV__) {
          console.warn(`[ImageWithShimmer] All sources failed for ${cacheKey}`);
        }
        // Notify parent that all sources failed (likely URL expiration)
        if (onErrorProp) {
          onErrorProp();
        }
      }
    };

    // Extract stable cache key from source or use provided one
    const stableCacheKey =
      cacheKey ||
      (typeof currentSource === 'object'
        ? currentSource.uri.split('?')[0] // Remove query params for stable key
        : String(currentSource));

    // Build source with cacheKey included for stable caching
    const sourceWithCacheKey =
      typeof currentSource === 'object'
        ? { ...currentSource, cacheKey: cacheKey || currentSource.uri?.split('?')[0] }
        : currentSource;

    return (
      <View style={[styles.container, containerStyle, style]} className={className}>
        <Image
          source={sourceWithCacheKey}
          style={[StyleSheet.absoluteFill, styles.image]}
          contentFit={resizeMode}
          cachePolicy={cachePolicy}
          onLoadStart={() => setIsLoading(true)}
          onLoad={() => setIsLoading(false)}
          onError={handleError}
          accessibilityLabel={alt}
          transition={200}
          recyclingKey={stableCacheKey}
        />
        {isLoading && (
          <View style={StyleSheet.absoluteFill}>
            <View style={[styles.shimmerBackground, { backgroundColor }]}>
              <Animated.View
                style={[
                  StyleSheet.absoluteFill,
                  {
                    transform: [
                      {
                        translateX: shimmerAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [-200, 200],
                        }),
                      },
                    ],
                  },
                ]}
              >
                <View
                  style={[
                    StyleSheet.absoluteFill,
                    {
                      backgroundColor: shimmerColors[0],
                      opacity: 0.3,
                    },
                  ]}
                />
                <View
                  style={[
                    StyleSheet.absoluteFill,
                    {
                      backgroundColor: shimmerColors[1],
                      opacity: 0.5,
                    },
                  ]}
                />
                <View
                  style={[
                    StyleSheet.absoluteFill,
                    {
                      backgroundColor: shimmerColors[2],
                      opacity: 0.3,
                    },
                  ]}
                />
              </Animated.View>
            </View>
          </View>
        )}
      </View>
    );
  }
);

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    backgroundColor: '#E5E7EB', // Base placeholder color
  },
  image: {
    width: '100%',
    height: '100%',
  },
  shimmerBackground: {
    flex: 1,
    overflow: 'hidden',
  },
});
