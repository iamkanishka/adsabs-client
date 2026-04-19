import { describe, it, expect } from "vitest";
import { HttpClient } from "../src/http/client.js";
import { RateLimitTracker } from "../src/http/ratelimit.js";
import { AdsError, ErrorKind } from "../src/errors/errors.js";
import { makeFetch, RATE_LIMIT_HEADERS } from "./helpers.js";

function makeHttp(responses: Parameters<typeof makeFetch>[0]) {
  const { fetch, calls } = makeFetch(responses);
  const tracker = new RateLimitTracker(100);
  const client = new HttpClient({
    baseUrl: "https://api.adsabs.harvard.edu/v1",
    apiToken: "test-token",
    fetch,
    retry: { maxAttempts: 1, baseBackoffMs: 0, maxBackoffMs: 0 },
    tracker,
  });
  return { client, calls, tracker };
}

describe("HttpClient", () => {
  describe("authentication", () => {
    it("sends Bearer token in Authorization header", async () => {
      const { client, calls } = makeHttp([{ status: 200, body: {} }]);
      await client.do("GET", "/search/query");
      expect(calls[0]!.headers["authorization"]).toBe("Bearer test-token");
    });

    it("sends Accept: application/json", async () => {
      const { client, calls } = makeHttp([{ status: 200, body: {} }]);
      await client.do("GET", "/search/query");
      expect(calls[0]!.headers["accept"]).toBe("application/json");
    });

    it("sends User-Agent header", async () => {
      const { client, calls } = makeHttp([{ status: 200, body: {} }]);
      await client.do("GET", "/search/query");
      expect(calls[0]!.headers["user-agent"]).toContain("adsabs-client");
    });
  });

  describe("URL building", () => {
    it("appends path to baseUrl", async () => {
      const { client, calls } = makeHttp([{ status: 200, body: {} }]);
      await client.do("GET", "/search/query");
      expect(calls[0]!.url).toContain("/v1/search/query");
    });

    it("appends query params", async () => {
      const { client, calls } = makeHttp([{ status: 200, body: {} }]);
      await client.do("GET", "/search/query", { params: { q: "stars", rows: 10 } });
      expect(calls[0]!.url).toContain("q=stars");
      expect(calls[0]!.url).toContain("rows=10");
    });
  });

  describe("JSON body", () => {
    it("sends Content-Type: application/json for jsonBody", async () => {
      const { client, calls } = makeHttp([{ status: 200, body: {} }]);
      await client.do("POST", "/metrics", { jsonBody: { bibcodes: ["abc"] } });
      expect(calls[0]!.headers["content-type"]).toContain("application/json");
      expect((calls[0]!.body as Record<string, unknown>)["bibcodes"]).toEqual(["abc"]);
    });

    it("sends rawBody with custom Content-Type", async () => {
      const { client, calls } = makeHttp([{ status: 200, body: {} }]);
      const raw = new TextEncoder().encode("bibcode\nabc");
      await client.do("POST", "/search/bigquery", {
        rawBody: raw,
        contentType: "big-query/csv",
      });
      expect(calls[0]!.headers["content-type"]).toContain("big-query/csv");
    });
  });

  describe("error mapping", () => {
    it("throws AdsError Unauthorized on 401", async () => {
      const { client } = makeHttp([{ status: 401, body: { error: "bad token" } }]);
      await expect(client.do("GET", "/search/query")).rejects.toMatchObject({
        kind: ErrorKind.Unauthorized,
        statusCode: 401,
      });
    });

    it("throws AdsError NotFound on 404", async () => {
      const { client } = makeHttp([{ status: 404, body: {} }]);
      await expect(client.do("GET", "/resolver/bad")).rejects.toMatchObject({
        kind: ErrorKind.NotFound,
      });
    });

    it("throws AdsError RateLimited on 429 with retryAfterMs", async () => {
      const { client } = makeHttp([{ status: 429, body: {}, headers: { "retry-after": "30" } }]);
      const err = await client.do("GET", "/search/query").catch((e) => e as AdsError);
      expect(err.kind).toBe(ErrorKind.RateLimited);
      expect(err.retryAfterMs).toBe(30_000);
    });

    it("throws AdsError Server on 500", async () => {
      const { client } = makeHttp([{ status: 500, body: { error: "oops" } }]);
      await expect(client.do("GET", "/search/query")).rejects.toMatchObject({
        kind: ErrorKind.Server,
        statusCode: 500,
      });
    });
  });

  describe("retry", () => {
    it("retries on 500 and succeeds on second attempt", async () => {
      const { fetch, calls } = makeFetch([
        { status: 500, body: {} },
        { status: 200, body: { ok: true } },
      ]);
      const tracker = new RateLimitTracker(100);
      const client = new HttpClient({
        baseUrl: "https://api.adsabs.harvard.edu/v1",
        apiToken: "test",
        fetch,
        retry: { maxAttempts: 2, baseBackoffMs: 0, maxBackoffMs: 0 },
        tracker,
      });
      const r = await client.do("GET", "/search/query");
      expect(calls.length).toBe(2);
      expect((r.body as Record<string, unknown>)["ok"]).toBe(true);
    });

    it("throws after exhausting all attempts", async () => {
      const { fetch } = makeFetch([{ status: 503, body: {} }]);
      const tracker = new RateLimitTracker(100);
      const client = new HttpClient({
        baseUrl: "https://api.adsabs.harvard.edu/v1",
        apiToken: "test",
        fetch,
        retry: { maxAttempts: 3, baseBackoffMs: 0, maxBackoffMs: 0 },
        tracker,
      });
      await expect(client.do("GET", "/search/query")).rejects.toMatchObject({
        kind: ErrorKind.Server,
      });
    });

    it("does not retry 401", async () => {
      const { fetch, calls } = makeFetch([{ status: 401, body: {} }]);
      const tracker = new RateLimitTracker(100);
      const client = new HttpClient({
        baseUrl: "https://api.adsabs.harvard.edu/v1",
        apiToken: "test",
        fetch,
        retry: { maxAttempts: 3, baseBackoffMs: 0, maxBackoffMs: 0 },
        tracker,
      });
      await expect(client.do("GET", "/search/query")).rejects.toMatchObject({
        kind: ErrorKind.Unauthorized,
      });
      expect(calls.length).toBe(1);
    });
  });

  describe("rate-limit tracking", () => {
    it("updates tracker from response headers", async () => {
      const { client, tracker } = makeHttp([
        { status: 200, body: {}, headers: RATE_LIMIT_HEADERS },
      ]);
      await client.do("GET", "/search/query");
      const info = tracker.status();
      expect(info.present).toBe(true);
      expect(info.remaining).toBe(4980);
      expect(info.limit).toBe(5000);
    });
  });

  describe("getJson / postJson / delete", () => {
    it("getJson returns parsed body", async () => {
      const { client } = makeHttp([{ status: 200, body: { key: "val" } }]);
      const r = await client.getJson<Record<string, string>>("/path");
      expect(r["key"]).toBe("val");
    });

    it("postJson sends JSON and returns parsed body", async () => {
      const { client, calls } = makeHttp([{ status: 200, body: { created: true } }]);
      const r = await client.postJson<Record<string, boolean>>("/path", { x: 1 });
      expect(r["created"]).toBe(true);
      expect((calls[0]!.body as Record<string, unknown>)["x"]).toBe(1);
    });

    it("delete resolves without a body", async () => {
      const { client } = makeHttp([{ status: 200, body: {} }]);
      await expect(client.delete("/path")).resolves.toBeUndefined();
    });
  });
});
