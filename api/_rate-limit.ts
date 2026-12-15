import {
  RATE_LIMIT_MAX_REQUESTS,
  RATE_LIMIT_MAX_TRACKED,
  RATE_LIMIT_WINDOW_MS,
} from './_constants.js';

interface Bucket {
  count: number;
  resetAt: number;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

const buckets = new Map<string, Bucket>();

function pruneExpired(now: number): void {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

function makeRoom(now: number): void {
  if (buckets.size < RATE_LIMIT_MAX_TRACKED) return;
  pruneExpired(now);
  if (buckets.size < RATE_LIMIT_MAX_TRACKED) return;
  const oldest = buckets.keys().next().value;
  if (oldest !== undefined) buckets.delete(oldest);
}

export function checkRateLimit(key: string, now: number = Date.now()): RateLimitResult {
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    makeRoom(now);
    buckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  current.count++;
  if (current.count <= RATE_LIMIT_MAX_REQUESTS) {
    return { allowed: true, retryAfterSeconds: 0 };
  }
  return { allowed: false, retryAfterSeconds: Math.ceil((current.resetAt - now) / 1000) };
}

export function resetRateLimit(): void {
  buckets.clear();
}
