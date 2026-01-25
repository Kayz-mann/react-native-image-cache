/**
 * Basic Example
 *
 * Shows the simplest way to use @kayzmann/react-native-image-cache
 */

import React from 'react';
import { View, StyleSheet } from 'react-native';
import { CachedImage } from '@kayzmann/react-native-image-cache';

interface Trade {
  id: number;
  serviceImage: string;        // S3 key: "trade_photo:9:abc123" (stable)
  serviceImageUrl: string;     // Presigned URL (expires in 15 min)
}

export function BasicExample() {
  const trade: Trade = {
    id: 9,
    serviceImage: 'trade_photo:9:aad6a00c7dfe5175',
    serviceImageUrl: 'https://dev-v1-trade-bay-bucket.s3.us-east-1.amazonaws.com/trade_photo:9:782f20a83cbfd37b?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=900&...',
  };

  return (
    <View style={styles.container}>
      <CachedImage
        url={trade.serviceImageUrl}      // Pre-signed URL (expires)
        cacheKey={trade.serviceImage}    // Stable S3 key
        style={styles.image}
        resizeMode="cover"
        alt="Trade service image"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
  },
  image: {
    width: 200,
    height: 200,
    borderRadius: 8,
  },
});
