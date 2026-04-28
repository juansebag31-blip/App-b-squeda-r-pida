type RateEntry = {
  count: number;
  resetAt: number;
};

const rateState = globalThis as typeof globalThis & {
  __mapsNearbyRateLimit?: Map<string, RateEntry>;
};

function getRateStore() {
  if (!rateState.__mapsNearbyRateLimit) {
    rateState.__mapsNearbyRateLimit = new Map<string, RateEntry>();
  }

  return rateState.__mapsNearbyRateLimit;
}

export function checkRateLimit(key: string, limit: number, windowMs: number) {
  const store = getRateStore();
  const current = store.get(key);
  const now = Date.now();

  if (!current || current.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1 };
  }

  if (current.count >= limit) {
    return { allowed: false, remaining: 0 };
  }

  current.count += 1;
  store.set(key, current);
  return { allowed: true, remaining: limit - current.count };
}
