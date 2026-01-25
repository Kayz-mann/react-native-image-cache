/**
 * Custom Configuration Example
 *
 * Shows how to configure the cache service with custom settings
 */

import React, { useEffect, useState } from 'react';
import { View, Text, Button, StyleSheet } from 'react-native';
import {
  imageCacheService,
  instagramLikePreset,
  CacheStats,
} from '@kayzmann/react-native-image-cache';

export function CustomConfigExample() {
  const [stats, setStats] = useState<CacheStats | null>(null);

  useEffect(() => {
    // Configure the cache service with Instagram-like preset
    imageCacheService.updateConfig(instagramLikePreset);

    // Or use custom configuration
    imageCacheService.updateConfig({
      maxCacheSizeMB: 150,
      maxCacheAgeDays: 45,
      maxConcurrentDownloads: 4,
      enableDebugLogging: true,
      onCacheHit: (key) => console.log('✅ Cache hit:', key),
      onCacheMiss: (key) => console.log('❌ Cache miss:', key),
      onEviction: (key, size) => {
        console.log('🗑️ Evicted:', key, `(${(size / 1024).toFixed(2)} KB)`);
      },
    });

    loadStats();
  }, []);

  const loadStats = async () => {
    const cacheStats = await imageCacheService.getCacheStats();
    setStats(cacheStats);
  };

  const handleClearCache = async () => {
    await imageCacheService.clearImageCache();
    await loadStats();
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Cache Statistics</Text>

      {stats && (
        <View style={styles.stats}>
          <Text style={styles.stat}>
            Total Images: {stats.totalImages}
          </Text>
          <Text style={styles.stat}>
            Cache Size: {stats.totalSizeMB.toFixed(2)} MB
          </Text>
          <Text style={styles.stat}>
            Oldest Image: {new Date(stats.oldestImageDate).toLocaleDateString()}
          </Text>
          <Text style={styles.stat}>
            Newest Image: {new Date(stats.newestImageDate).toLocaleDateString()}
          </Text>
        </View>
      )}

      <Button title="Refresh Stats" onPress={loadStats} />
      <Button title="Clear Cache" onPress={handleClearCache} color="red" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 16,
  },
  stats: {
    backgroundColor: '#f5f5f5',
    padding: 16,
    borderRadius: 8,
    marginBottom: 16,
  },
  stat: {
    fontSize: 14,
    marginBottom: 8,
  },
});
