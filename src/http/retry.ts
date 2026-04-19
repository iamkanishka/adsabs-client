/** Full-jitter exponential back-off and retry policy. */

export function fullJitter(attempt: number, baseMs: number, capMs: number): number {
  if (baseMs <= 0 || capMs <= 0) return 0;
  const exp = Math.min(attempt, 30);
  const ceiling = Math.min(capMs, baseMs * Math.pow(2, exp));
  return Math.floor(Math.random() * ceiling);
}

export const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);

export function isRetryable(status: number): boolean {
  return RETRYABLE_STATUSES.has(status);
}

export interface RetryPolicy {
  readonly maxAttempts: number;
  readonly baseBackoffMs: number;
  readonly maxBackoffMs: number;
  readonly onRetry?: ((attempt: number, reason: unknown, waitMs: number) => void) | undefined;
}

export const DEFAULT_RETRY: RetryPolicy = {
  maxAttempts: 4,
  baseBackoffMs: 500,
  maxBackoffMs: 30_000,
};

export function sleepJitter(
  retryIdx: number,
  policy: RetryPolicy,
  signal?: AbortSignal,
  reason?: unknown,
): Promise<void> {
  const ms = fullJitter(retryIdx, policy.baseBackoffMs, policy.maxBackoffMs);
  policy.onRetry?.(retryIdx + 1, reason, ms);
  if (ms === 0) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
}
