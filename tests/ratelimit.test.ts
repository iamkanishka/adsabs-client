import { describe, it, expect, vi } from "vitest";
import {
  parseRateLimitHeaders,
  RateLimitTracker,
  isRateLimitLow,
  EMPTY_RATE_LIMIT,
} from "../src/http/ratelimit.js";

describe("parseRateLimitHeaders", () => {
  it("parses all three headers", () => {
    const h = new Headers({
      "x-ratelimit-limit": "5000",
      "x-ratelimit-remaining": "4980",
      "x-ratelimit-reset": "1735689600",
    });
    const info = parseRateLimitHeaders(h);
    expect(info.present).toBe(true);
    expect(info.limit).toBe(5000);
    expect(info.remaining).toBe(4980);
    expect(info.resetAt).toBe(1735689600 * 1000);
  });

  it("returns present=false when headers absent", () => {
    const info = parseRateLimitHeaders(new Headers());
    expect(info.present).toBe(false);
    expect(info.limit).toBe(0);
    expect(info.remaining).toBe(0);
  });

  it("sets present=true on any single header", () => {
    const h = new Headers({ "x-ratelimit-remaining": "100" });
    expect(parseRateLimitHeaders(h).present).toBe(true);
  });

  it("ignores non-numeric values", () => {
    const h = new Headers({ "x-ratelimit-limit": "many" });
    const info = parseRateLimitHeaders(h);
    expect(info.limit).toBe(0);
    expect(info.present).toBe(false);
  });
});

describe("isRateLimitLow", () => {
  it("returns true when remaining < threshold and present", () => {
    expect(isRateLimitLow({ ...EMPTY_RATE_LIMIT, present: true, remaining: 50 }, 100)).toBe(true);
  });

  it("returns false when remaining >= threshold", () => {
    expect(isRateLimitLow({ ...EMPTY_RATE_LIMIT, present: true, remaining: 100 }, 100)).toBe(false);
  });

  it("returns false when not present", () => {
    expect(isRateLimitLow({ ...EMPTY_RATE_LIMIT, remaining: 5 }, 100)).toBe(false);
  });
});

describe("RateLimitTracker", () => {
  it("status returns empty before any records", () => {
    const t = new RateLimitTracker(100);
    expect(t.status().present).toBe(false);
  });

  it("updates status after record()", () => {
    const t = new RateLimitTracker(100);
    t.record({ limit: 5000, remaining: 4999, resetAt: 0, present: true });
    expect(t.status().remaining).toBe(4999);
  });

  it("does not update on present=false", () => {
    const t = new RateLimitTracker(100);
    t.record({ limit: 5000, remaining: 4999, resetAt: 0, present: true });
    t.record({ limit: 0, remaining: 0, resetAt: 0, present: false });
    expect(t.status().remaining).toBe(4999);
  });

  it("fires onWarn exactly once when threshold first crossed", () => {
    const warn = vi.fn();
    const t = new RateLimitTracker(100, warn);
    t.record({ ...EMPTY_RATE_LIMIT, present: true, remaining: 200 });
    expect(warn).not.toHaveBeenCalled();
    t.record({ ...EMPTY_RATE_LIMIT, present: true, remaining: 99 }); // crosses threshold
    expect(warn).toHaveBeenCalledOnce();
    t.record({ ...EMPTY_RATE_LIMIT, present: true, remaining: 50 }); // still low
    expect(warn).toHaveBeenCalledOnce();
  });

  it("re-fires onWarn after quota recovers", () => {
    const warn = vi.fn();
    const t = new RateLimitTracker(100, warn);
    t.record({ ...EMPTY_RATE_LIMIT, present: true, remaining: 50 }); // low → fire
    t.record({ ...EMPTY_RATE_LIMIT, present: true, remaining: 5000 }); // recovered
    t.record({ ...EMPTY_RATE_LIMIT, present: true, remaining: 30 }); // low again → fire
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("status() returns a copy, not the internal reference", () => {
    const t = new RateLimitTracker(100);
    const s1 = t.status();
    t.record({ limit: 5000, remaining: 4999, resetAt: 0, present: true });
    expect(s1.remaining).toBe(0); // original copy unchanged
  });
});
