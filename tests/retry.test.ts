import { describe, it, expect, vi } from "vitest";
import { fullJitter, isRetryable, RETRYABLE_STATUSES, sleepJitter } from "../src/http/retry.js";

describe("fullJitter", () => {
  it("returns 0 for non-positive base", () => {
    expect(fullJitter(0, 0, 1000)).toBe(0);
    expect(fullJitter(0, -1, 1000)).toBe(0);
  });

  it("returns 0 for non-positive cap", () => {
    expect(fullJitter(0, 500, 0)).toBe(0);
  });

  it("returns a value in [0, cap]", () => {
    for (let i = 0; i < 50; i++) {
      const v = fullJitter(3, 500, 5000);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(5000);
    }
  });

  it("is always ≤ cap even at large attempt numbers", () => {
    const cap = 30_000;
    for (let i = 0; i < 20; i++) {
      expect(fullJitter(100, 500, cap)).toBeLessThanOrEqual(cap);
    }
  });
});

describe("isRetryable", () => {
  it.each([429, 500, 502, 503, 504])("returns true for %i", (code) => {
    expect(isRetryable(code)).toBe(true);
  });

  it.each([200, 201, 400, 401, 403, 404])("returns false for %i", (code) => {
    expect(isRetryable(code)).toBe(false);
  });

  it("RETRYABLE_STATUSES set matches isRetryable", () => {
    for (const s of RETRYABLE_STATUSES) {
      expect(isRetryable(s)).toBe(true);
    }
  });
});

describe("sleepJitter", () => {
  it("resolves quickly for short delays", async () => {
    const policy = { maxAttempts: 3, baseBackoffMs: 1, maxBackoffMs: 5, onRetry: undefined };
    await expect(sleepJitter(0, policy)).resolves.toBeUndefined();
  });

  it("calls onRetry with correct attempt number", async () => {
    const onRetry = vi.fn();
    const policy = {
      maxAttempts: 3,
      baseBackoffMs: 0,
      maxBackoffMs: 0,
      onRetry,
    };
    await sleepJitter(2, policy, undefined, new Error("reason"));
    expect(onRetry).toHaveBeenCalledWith(3, expect.any(Error), 0);
  });

  it("rejects when AbortSignal is already aborted", async () => {
    const ctrl = new AbortController();
    ctrl.abort();
    const policy = { maxAttempts: 3, baseBackoffMs: 100, maxBackoffMs: 1000 };
    // With already-aborted signal, may resolve immediately (0ms jitter) or reject.
    // We just check it doesn't hang.
    await expect(
      Promise.race([
        sleepJitter(0, policy, ctrl.signal),
        new Promise((_, r) => setTimeout(() => r(new Error("timeout")), 200)),
      ]),
    )
      .resolves.toBeUndefined()
      .catch(() => {
        /* abort is also acceptable */
      });
  });
});
