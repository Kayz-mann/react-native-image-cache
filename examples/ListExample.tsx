/**
 * List Example with Pre-caching
 *
 * Shows how to use the package with FlatList and pre-cache images
 */

import React from 'react';
import { View, FlatList, Text, StyleSheet } from 'react-native';
import { CachedImage, usePreCacheImages } from '@kayzmann/react-native-image-cache';

interface Trade {
  id: number;
  title: string;
  serviceImage: string;
  serviceImageUrl: string;
}

interface ListExampleProps {
  trades: Trade[];
}

export function ListExample({ trades }: ListExampleProps) {
  // Pre-cache all images in the background
  usePreCacheImages(
    trades.map(trade => ({
      url: trade.serviceImageUrl,
      cacheKey: trade.serviceImage,
    }))
  );

  return (
    <FlatList
      data={trades}
      keyExtractor={(item) => item.id.toString()}
      renderItem={({ item }) => (
        <View style={styles.tradeCard}>
          <CachedImage
            url={item.serviceImageUrl}
            cacheKey={item.serviceImage}
            style={styles.image}
            resizeMode="cover"
          />
          <Text style={styles.title}>{item.title}</Text>
        </View>
      )}
      contentContainerStyle={styles.list}
    />
  );
}

const styles = StyleSheet.create({
  list: {
    padding: 16,
  },
  tradeCard: {
    marginBottom: 16,
    backgroundColor: '#fff',
    borderRadius: 8,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  image: {
    width: '100%',
    height: 200,
  },
  title: {
    padding: 12,
    fontSize: 16,
    fontWeight: '600',
  },
});
