export interface AttemptLimiter {
  /** Milliseconds until attempts are accepted again; 0 when not locked. */
  lockedFor(now?: number): number;
  /** Records a failed attempt; enough of them inside the window start a lockout. */
  fail(now?: number): void;
  /** Forgets every recorded failure and any lockout. */
  reset(): void;
}

/**
 * In-memory failed-attempt counter (single process, like the event bus): `max` failures within
 * `windowMs` lock further attempts out for `lockMs`. Deliberately one bucket for every caller,
 * not one per client: the only address available is a client-supplied X-Forwarded-For.
 * Keep the lockout short, because it also holds off the owner while someone is guessing.
 */
export function createAttemptLimiter(max = 10, windowMs = 60_000, lockMs = 30_000): AttemptLimiter {
  let failures: number[] = [];
  let lockedUntil = 0;
  return {
    lockedFor: (now = Date.now()) => Math.max(0, lockedUntil - now),
    fail(now = Date.now()) {
      failures = failures.filter((t) => now - t < windowMs);
      failures.push(now);
      if (failures.length >= max) {
        lockedUntil = now + lockMs;
        failures = [];
      }
    },
    reset() {
      failures = [];
      lockedUntil = 0;
    },
  };
}
