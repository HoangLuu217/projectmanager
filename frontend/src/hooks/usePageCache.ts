import { useEffect, useRef } from 'react';

/**
 * Page-level cache hook
 * Giữ cache data khi chuyển trang, chỉ clear cache khi component unmount
 * 
 * Usage:
 * const { data, setData, isLoading, setIsLoading } = usePageCache('sprint-page', {
 *   initialData: [],
 *   ttl: 5 * 60 * 1000 // 5 minutes
 * });
 */

interface CacheOptions {
  initialData?: any;
  ttl?: number; // Time to live in ms (default: 30 minutes)
}

interface CacheEntry {
  data: any;
  timestamp: number;
}

// Global cache store
const globalCache = new Map<string, CacheEntry>();

export const usePageCache = (
  cacheKey: string,
  options: CacheOptions = {}
) => {
  const { initialData = null, ttl = 30 * 60 * 1000 } = options;
  
  const dataRef = useRef(initialData);
  const isLoadingRef = useRef(false);
  const cacheTimeRef = useRef<number | null>(null);

  // Check if cache is valid
  const isCacheValid = () => {
    if (!globalCache.has(cacheKey)) return false;
    
    const entry = globalCache.get(cacheKey)!;
    const now = Date.now();
    const age = now - entry.timestamp;
    
    return age < ttl;
  };

  // Get cached data
  const getCachedData = () => {
    if (!isCacheValid()) {
      globalCache.delete(cacheKey);
      return null;
    }
    return globalCache.get(cacheKey)?.data ?? null;
  };

  // Initialize cache from global store on mount
  useEffect(() => {
    const cached = getCachedData();
    if (cached !== null) {
      dataRef.current = cached;
      console.log(`[usePageCache] Loaded cached data for key: ${cacheKey}`);
    }
  }, [cacheKey]);

  // Set data and update cache
  const setData = (newData: any) => {
    dataRef.current = newData;
    globalCache.set(cacheKey, {
      data: newData,
      timestamp: Date.now()
    });
    console.log(`[usePageCache] Updated cache for key: ${cacheKey}`);
  };

  // Set loading state
  const setIsLoading = (loading: boolean) => {
    isLoadingRef.current = loading;
  };

  // Clear this page's cache
  const clearCache = () => {
    globalCache.delete(cacheKey);
    dataRef.current = initialData;
    console.log(`[usePageCache] Cleared cache for key: ${cacheKey}`);
  };

  // Clear all cache
  const clearAllCache = () => {
    globalCache.clear();
    dataRef.current = initialData;
    console.log('[usePageCache] Cleared all cache');
  };

  return {
    data: dataRef.current,
    setData,
    isLoading: isLoadingRef.current,
    setIsLoading,
    get hasCachedData() {
      return isCacheValid();
    },
    clearCache,
    clearAllCache,
    getCachedData
  };
};

/**
 * Hook to get cache status
 * Useful for debugging
 */
export const useCacheStatus = () => {
  return {
    getCacheSize: () => globalCache.size,
    getAllCacheKeys: () => Array.from(globalCache.keys()),
    getCacheEntry: (key: string) => globalCache.get(key),
    clearAllCache: () => globalCache.clear()
  };
};
