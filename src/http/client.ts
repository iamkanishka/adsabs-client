/**
 * Core HTTP client for the ADS API.
 * Uses native `fetch` (Node ≥ 18). Provides bearer-token auth, retry with
 * full-jitter back-off, JSON encode/decode, rate-limit tracking, typed errors.
 */

import {
  type AdsError,
  ErrorKind,
  decodeError,
  extractErrorMessage,
  fromHttpStatus,
  networkError,
  parseRetryAfterHeader,
} from "../errors/errors.js";
import type { RateLimitInfo } from "./ratelimit.js";
import { parseRateLimitHeaders, type RateLimitTracker } from "./ratelimit.js";
import { isRetryable, sleepJitter, type RetryPolicy } from "./retry.js";

const VERSION = "0.1.0";
const MAX_BODY_BYTES = 10 * 1024 * 1024; // 10 MiB

export interface HttpClientConfig {
  readonly baseUrl: string;
  readonly apiToken: string;
  readonly userAgent?: string;
  readonly fetch?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  readonly retry: RetryPolicy;
  readonly tracker: RateLimitTracker;
}

export interface HttpResponse {
  readonly statusCode: number;
  readonly headers: Headers;
  readonly body: unknown;
  readonly rateLimit: RateLimitInfo;
}

export interface RequestOptions {
  readonly params?: Record<string, string | number | boolean | undefined>;
  readonly jsonBody?: unknown;
  readonly rawBody?: Uint8Array;
  readonly contentType?: string;
  readonly signal?: AbortSignal;
  readonly headers?: Record<string, string>;
}

export class HttpClient {
  private readonly cfg: HttpClientConfig;
  private readonly _fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

  constructor(cfg: HttpClientConfig) {
    this.cfg = cfg;
    this._fetch = cfg.fetch ?? globalThis.fetch.bind(globalThis);
  }

  async do(method: string, path: string, opts: RequestOptions = {}): Promise<HttpResponse> {
    const maxAttempts = this.cfg.retry.maxAttempts;
    let lastError: unknown;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (attempt > 0) {
        await sleepJitter(attempt - 1, this.cfg.retry, opts.signal, lastError);
      }

      let resp: Response;
      try {
        resp = await this.once(method, path, opts);
      } catch (err) {
        lastError = err;
        if (isAbort(err)) throw err instanceof Error ? networkError(err) : networkError(err);
        continue;
      }

      const rateLimit = parseRateLimitHeaders(resp.headers);
      this.cfg.tracker.record(rateLimit);

      if (isRetryable(resp.status) && attempt < maxAttempts - 1) {
        lastError = new Error(`HTTP ${resp.status.toString()}`);
        continue;
      }

      const text = await readCapped(resp);

      if (resp.status < 200 || resp.status >= 300) {
        const retryAfterMs = parseRetryAfterHeader(resp.headers);
        throw fromHttpStatus(resp.status, extractErrorMessage(text), retryAfterMs);
      }

      const ct = resp.headers.get("content-type") ?? "";
      let body: unknown;
      if (ct.includes("json")) {
        try {
          body = JSON.parse(text) as unknown;
        } catch (e) {
          throw decodeError(e);
        }
      } else {
        body = text;
      }

      return { statusCode: resp.status, headers: resp.headers, body, rateLimit };
    }

    if (lastError instanceof Error) throw networkError(lastError);
    throw networkError(lastError);
  }

  async getJson<T>(path: string, opts?: RequestOptions): Promise<T> {
    const r = await this.do("GET", path, opts);
    return r.body as T;
  }

  async postJson<T>(path: string, body: unknown, opts?: RequestOptions): Promise<T> {
    const r = await this.do("POST", path, { ...opts, jsonBody: body });
    return r.body as T;
  }

  async putJson<T>(path: string, body: unknown, opts?: RequestOptions): Promise<T> {
    const r = await this.do("PUT", path, { ...opts, jsonBody: body });
    return r.body as T;
  }

  async delete(path: string, opts?: RequestOptions): Promise<void> {
    await this.do("DELETE", path, opts);
  }

  private async once(method: string, path: string, opts: RequestOptions): Promise<Response> {
    let url = this.cfg.baseUrl + path;

    if (opts.params !== undefined) {
      const sp = new URLSearchParams();
      for (const [k, v] of Object.entries(opts.params)) {
        if (v !== undefined) sp.set(k, String(v));
      }
      const qs = sp.toString();
      if (qs.length > 0) url += "?" + qs;
    }

    const headers = new Headers({
      Authorization: `Bearer ${this.cfg.apiToken}`,
      "User-Agent":
        this.cfg.userAgent ??
        `adsabs-client/${VERSION} (TypeScript; +https://github.com/iamkanishka/adsabs-client-ts)`,
      Accept: "application/json",
    });

    for (const [k, v] of Object.entries(opts.headers ?? {})) {
      headers.set(k, v);
    }

    let fetchBody: BodyInit | undefined;
    if (opts.rawBody !== undefined) {
      headers.set("Content-Type", opts.contentType ?? "application/octet-stream");
      fetchBody = opts.rawBody as BodyInit;
    } else if (opts.jsonBody !== undefined) {
      headers.set("Content-Type", "application/json");
      fetchBody = JSON.stringify(opts.jsonBody);
    }

    return this._fetch(url, {
      method,
      headers,
      ...(fetchBody !== undefined ? { body: fetchBody } : {}),
      ...(opts.signal !== undefined ? { signal: opts.signal } : {}),
    });
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function isAbort(err: unknown): boolean {
  return (
    (err instanceof Error && (err as AdsError).kind === ErrorKind.Aborted) ||
    (err instanceof Error && err.name === "AbortError")
  );
}

async function readCapped(resp: Response): Promise<string> {
  const reader = resp.body?.getReader();
  if (reader === undefined) return resp.text();

  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    // value is always defined when done=false per ReadableStream spec
    {
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
  }
  const merged = new Uint8Array(chunks.reduce((a, c) => a + c.byteLength, 0));
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(merged);
}
