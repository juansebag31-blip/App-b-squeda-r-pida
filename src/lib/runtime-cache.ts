type CacheEntry<T> = {
  expiresAt: number;
  value: T;
};

const cacheStore = globalThis as typeof globalThis & {
  __mapsNearbyCache?: Map<string, CacheEntry<unknown>>;
};

function getCacheStore() {
  if (!cacheStore.__mapsNearbyCache) {
    cacheStore.__mapsNearbyCache = new Map<string, CacheEntry<unknown>>();
  }

  return cacheStore.__mapsNearbyCache;
}

export function readCache<T>(key: string) {
  const entry = getCacheStore().get(key) as CacheEntry<T> | undefined;

  if (!entry || entry.expiresAt <= Date.now()) {
    getCacheStore().delete(key);
    return undefined;
  }

  return entry.value;
}

export function writeCache<T>(key: string, value: T, ttlMs: number) {
  getCacheStore().set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
  });
}
