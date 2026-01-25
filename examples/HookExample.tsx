/**
 * Hook Example
 *
 * Shows how to use the useCachedImage hook for more control
 */

import React from 'react';
import { View, Image, Text, Button, ActivityIndicator, StyleSheet } from 'react-native';
import { useCachedImage } from '@kayzmann/react-native-image-cache';

interface HookExampleProps {
  url: string;
  cacheKey: string;
  fallbackUrl?: string;
}

export function HookExample({ url, cacheKey, fallbackUrl }: HookExampleProps) {
  const { source, isCached, isLoading, refresh } = useCachedImage({
    url,
    cacheKey,
    fallbackUrl,
  });

  return (
    <View style={styles.container}>
      <View style={styles.imageContainer}>
        {source ? (
          <Image
            source={{ uri: source }}
            style={styles.image}
            resizeMode="cover"
          />
        ) : (
          <View style={[styles.image, styles.placeholder]}>
            <Text>No Image</Text>
          </View>
        )}

        {isLoading && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color="#fff" />
          </View>
        )}
      </View>

      <View style={styles.info}>
        <Text style={styles.status}>
          Status: {isCached ? '✅ Cached' : isLoading ? '⏳ Loading...' : '❌ Not Cached'}
        </Text>
        <Text style={styles.detail}>Cache Key: {cacheKey}</Text>
      </View>

      <Button
        title="Force Refresh"
        onPress={refresh}
        disabled={isLoading}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
  },
  imageContainer: {
    position: 'relative',
    marginBottom: 16,
  },
  image: {
    width: '100%',
    height: 200,
    borderRadius: 8,
  },
  placeholder: {
    backgroundColor: '#e0e0e0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
  },
  info: {
    backgroundColor: '#f5f5f5',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  status: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  detail: {
    fontSize: 12,
    color: '#666',
  },
});
