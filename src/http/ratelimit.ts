/** Rate-limit header parsing and quota tracking. */

export interface RateLimitInfo {
  readonly limit: number;
  readonly remaining: number;
  readonly resetAt: number;
  readonly present: boolean;
}

export const EMPTY_RATE_LIMIT: RateLimitInfo = {
  limit: 0,
  remaining: 0,
  resetAt: 0,
  present: false,
};

export function parseRateLimitHeaders(headers: Headers): RateLimitInfo {
  let limit = 0;
  let remaining = 0;
  let resetAt = 0;
  let present = false;

  const limitStr = headers.get("x-ratelimit-limit");
  if (limitStr !== null) {
    const n = parseInt(limitStr, 10);
    if (!isNaN(n)) {
      limit = n;
      present = true;
    }
  }

  const remainingStr = headers.get("x-ratelimit-remaining");
  if (remainingStr !== null) {
    const n = parseInt(remainingStr, 10);
    if (!isNaN(n)) {
      remaining = n;
      present = true;
    }
  }

  const resetStr = headers.get("x-ratelimit-reset");
  if (resetStr !== null) {
    const unix = parseInt(resetStr, 10);
    if (!isNaN(unix)) {
      resetAt = unix * 1000;
      present = true;
    }
  }

  return { limit, remaining, resetAt, present };
}

export function isRateLimitLow(info: RateLimitInfo, threshold: number): boolean {
  return info.present && info.remaining < threshold;
}

export class RateLimitTracker {
  private current: RateLimitInfo = { ...EMPTY_RATE_LIMIT };
  private readonly threshold: number;
  private readonly onWarn: ((info: RateLimitInfo) => void) | undefined;
  private warnFired = false;

  constructor(threshold: number, onWarn?: (info: RateLimitInfo) => void) {
    this.threshold = threshold;
    this.onWarn = onWarn;
  }

  record(info: RateLimitInfo): void {
    if (!info.present) return;
    const prev = this.current;
    this.current = info;

    if (this.threshold > 0 && this.onWarn !== undefined) {
      const wasLow = prev.present && prev.remaining < this.threshold;
      const nowLow = info.remaining < this.threshold;
      if (nowLow && !wasLow && !this.warnFired) {
        this.warnFired = true;
        this.onWarn(info);
      }
      if (!nowLow) this.warnFired = false;
    }
  }

  status(): RateLimitInfo {
    return { ...this.current };
  }
}
