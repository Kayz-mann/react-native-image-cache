declare module 'expo-image' {
  import { ComponentType } from 'react';
  import { ImageStyle, StyleProp, ViewStyle } from 'react-native';

  export type ImageContentFit = 'contain' | 'cover' | 'fill' | 'none' | 'scale-down';

  export interface ImageProps {
    source?: { uri: string; cacheKey?: string } | number | string;
    style?: StyleProp<ImageStyle>;
    contentFit?: ImageContentFit;
    transition?: number | object;
    onLoad?: () => void;
    onLoadStart?: () => void;
    onError?: (error: any) => void;
    placeholder?: string;
    alt?: string;
    accessibilityLabel?: string;
    cachePolicy?: 'none' | 'disk' | 'memory' | 'memory-disk';
    recyclingKey?: string;
  }

  export const Image: ComponentType<ImageProps>;
}
