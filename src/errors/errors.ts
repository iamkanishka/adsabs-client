/**
 * Structured error types for the ADS client.
 *
 * Every method in this library throws (or rejects with) an `AdsError`.
 * Switch on `error.kind` rather than parsing error messages.
 *
 * @example
 * ```ts
 * import { AdsError, ErrorKind } from 'adsabs-client';
 * try {
 *   await client.search.query('black holes');
 * } catch (err) {
 *   if (err instanceof AdsError) {
 *     switch (err.kind) {
 *       case ErrorKind.RateLimited:
 *         await delay(err.retryAfterMs);
 *         break;
 *       case ErrorKind.Unauthorized:
 *         throw new Error('Check your ADS_API_TOKEN');
 *     }
 *   }
 * }
 * ```
 */

/** Classifies an error so callers can switch without string parsing. */
export const ErrorKind = {
  Unknown: "unknown",
  Unauthorized: "unauthorized",
  Forbidden: "forbidden",
  NotFound: "not_found",
  RateLimited: "rate_limited",
  Server: "server_error",
  Network: "network_error",
  Decode: "decode_error",
  Validation: "validation_error",
  Aborted: "aborted",
} as const;

export type ErrorKind = (typeof ErrorKind)[keyof typeof ErrorKind];

/** The single structured error type for all ADS client operations. */
export class AdsError extends Error {
  readonly kind: ErrorKind;
  readonly statusCode: number;
  readonly retryAfterMs: number;
  override readonly cause: unknown;

  constructor(opts: {
    kind: ErrorKind;
    message: string;
    statusCode?: number;
    retryAfterMs?: number;
    cause?: unknown;
  }) {
    super(opts.message);
    this.name = "AdsError";
    this.kind = opts.kind;
    this.statusCode = opts.statusCode ?? 0;
    this.retryAfterMs = opts.retryAfterMs ?? 0;
    this.cause = opts.cause;
    Object.setPrototypeOf(this, new.target.prototype);
  }

  override toString(): string {
    if (this.statusCode !== 0) {
      return `AdsError [${this.kind}] HTTP ${this.statusCode.toString()}: ${this.message}`;
    }
    return `AdsError [${this.kind}]: ${this.message}`;
  }
}

// ─── Factory helpers ──────────────────────────────────────────────────────────

export function validationError(message: string): AdsError {
  return new AdsError({ kind: ErrorKind.Validation, message });
}

export function networkError(cause: unknown): AdsError {
  const message = cause instanceof Error ? `network error: ${cause.message}` : "network error";
  return new AdsError({ kind: ErrorKind.Network, message, cause });
}

export function decodeError(cause: unknown): AdsError {
  const message = cause instanceof Error ? `decode error: ${cause.message}` : "decode error";
  return new AdsError({ kind: ErrorKind.Decode, message, cause });
}

export function fromHttpStatus(status: number, body: string, retryAfterMs: number): AdsError {
  if (status === 401) {
    return new AdsError({
      kind: ErrorKind.Unauthorized,
      message: body.length > 0 ? body : "unauthorized: check your ADS API token",
      statusCode: status,
    });
  }
  if (status === 403) {
    return new AdsError({
      kind: ErrorKind.Forbidden,
      message: body.length > 0 ? body : "forbidden: insufficient permissions",
      statusCode: status,
    });
  }
  if (status === 404) {
    return new AdsError({
      kind: ErrorKind.NotFound,
      message: body.length > 0 ? body : "not found",
      statusCode: status,
    });
  }
  if (status === 429) {
    const secs = Math.round(retryAfterMs / 1000);
    return new AdsError({
      kind: ErrorKind.RateLimited,
      message: `rate limit exceeded; retry after ${secs.toString()}s`,
      statusCode: status,
      retryAfterMs,
    });
  }
  if (status >= 500) {
    return new AdsError({
      kind: ErrorKind.Server,
      message: body.length > 0 ? body : `server error (HTTP ${status.toString()})`,
      statusCode: status,
    });
  }
  return new AdsError({
    kind: ErrorKind.Unknown,
    message: body.length > 0 ? body : `unexpected status ${status.toString()}`,
    statusCode: status,
  });
}

export function parseRetryAfterHeader(headers: Headers): number {
  const v = headers.get("retry-after");
  if (v === null) return 60_000;
  const secs = parseFloat(v);
  if (Number.isFinite(secs) && secs > 0) return Math.round(secs * 1000);
  return 60_000;
}

export function extractErrorMessage(text: string): string {
  try {
    const obj = JSON.parse(text) as Record<string, unknown>;
    if (typeof obj["error"] === "string") return obj["error"];
    if (typeof obj["message"] === "string") return obj["message"];
  } catch {
    // not JSON
  }
  return text.slice(0, 300);
}
