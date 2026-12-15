import { beforeEach, describe, expect, it } from 'vitest';
import {
  RATE_LIMIT_MAX_REQUESTS,
  RATE_LIMIT_MAX_TRACKED,
  RATE_LIMIT_WINDOW_MS,
} from './_constants.js';
import { checkRateLimit, resetRateLimit } from './_rate-limit.js';

describe('checkRateLimit', () => {
  beforeEach(() => resetRateLimit());

  it('allows requests up to the limit', () => {
    for (let i = 0; i < RATE_LIMIT_MAX_REQUESTS; i++) {
      expect(checkRateLimit('a', 1000).allowed).toBe(true);
    }
  });

  it('blocks the request after the limit and reports retry time', () => {
    for (let i = 0; i < RATE_LIMIT_MAX_REQUESTS; i++) checkRateLimit('a', 1000);

    const result = checkRateLimit('a', 1000 + 10_000);

    expect(result.allowed).toBe(false);
    expect(result.retryAfterSeconds).toBe(Math.ceil((RATE_LIMIT_WINDOW_MS - 10_000) / 1000));
  });

  it('isolates keys from each other', () => {
    for (let i = 0; i < RATE_LIMIT_MAX_REQUESTS + 1; i++) checkRateLimit('a', 1000);

    expect(checkRateLimit('b', 1000).allowed).toBe(true);
  });

  it('opens a new window after the previous one expires', () => {
    for (let i = 0; i < RATE_LIMIT_MAX_REQUESTS + 1; i++) checkRateLimit('a', 1000);

    const result = checkRateLimit('a', 1000 + RATE_LIMIT_WINDOW_MS);

    expect(result.allowed).toBe(true);
  });

  it('evicts entries when the tracked limit is reached', () => {
    for (let i = 0; i < RATE_LIMIT_MAX_TRACKED + 10; i++) {
      expect(checkRateLimit(`client-${i}`, 1000).allowed).toBe(true);
    }

    expect(checkRateLimit('client-0', 1000).allowed).toBe(true);
  });

  it('prunes expired entries before evicting live ones', () => {
    for (let i = 0; i < RATE_LIMIT_MAX_TRACKED; i++) checkRateLimit(`old-${i}`, 0);
    for (let i = 0; i < RATE_LIMIT_MAX_REQUESTS; i++) checkRateLimit('live', RATE_LIMIT_WINDOW_MS);

    checkRateLimit('new', RATE_LIMIT_WINDOW_MS);

    expect(checkRateLimit('live', RATE_LIMIT_WINDOW_MS).allowed).toBe(false);
  });
});
