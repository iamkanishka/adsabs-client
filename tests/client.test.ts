import { describe, it, expect } from "vitest";
import { AdsClient } from "../src/index.js";
import { makeFetch, searchBody } from "./helpers.js";

describe("AdsClient constructor", () => {
  it("throws when apiToken is missing", () => {
    expect(() => new AdsClient({ apiToken: "" })).toThrow(/apiToken is required/i);
  });

  it("creates client successfully with just apiToken", () => {
    expect(() => new AdsClient({ apiToken: "tok" })).not.toThrow();
  });

  it("exposes all service instances", () => {
    const client = new AdsClient({ apiToken: "tok" });
    expect(client.search).toBeDefined();
    expect(client.export).toBeDefined();
    expect(client.metrics).toBeDefined();
    expect(client.libraries).toBeDefined();
    expect(client.journals).toBeDefined();
    expect(client.resolver).toBeDefined();
    expect(client.objects).toBeDefined();
    expect(client.oracle).toBeDefined();
    expect(client.vis).toBeDefined();
    expect(client.accounts).toBeDefined();
    expect(client.citationHelper).toBeDefined();
    expect(client.feedback).toBeDefined();
    expect(client.pagination).toBeDefined();
  });

  it("accepts custom baseUrl", async () => {
    const { fetch, calls } = makeFetch([{ status: 200, body: searchBody(0) }]);
    const client = new AdsClient({
      apiToken: "tok",
      fetch,
      baseUrl: "https://custom.ads.api/v1",
      maxAttempts: 1,
    });
    await client.search.query("stars");
    expect(calls[0]!.url).toContain("custom.ads.api");
  });

  it("accepts custom userAgent", async () => {
    const { fetch, calls } = makeFetch([{ status: 200, body: searchBody(0) }]);
    const client = new AdsClient({
      apiToken: "tok",
      fetch,
      userAgent: "my-app/1.0",
      maxAttempts: 1,
    });
    await client.search.query("stars");
    expect(calls[0]!.headers["user-agent"]).toBe("my-app/1.0");
  });

  it("onRetry callback is called on retries", async () => {
    const retries: number[] = [];
    const { fetch } = makeFetch([
      { status: 500, body: {} },
      { status: 200, body: searchBody(0) },
    ]);
    const client = new AdsClient({
      apiToken: "tok",
      fetch,
      maxAttempts: 2,
      baseBackoffMs: 0,
      maxBackoffMs: 0,
      onRetry: (attempt) => retries.push(attempt),
    });
    await client.search.query("stars");
    expect(retries).toEqual([1]);
  });
});

describe("AdsClient.rateLimitStatus", () => {
  it("returns zero Info before any request", () => {
    const client = new AdsClient({ apiToken: "tok" });
    const info = client.rateLimitStatus();
    expect(info.present).toBe(false);
  });

  it("returns populated Info after a request with rate-limit headers", async () => {
    const { fetch } = makeFetch([
      {
        status: 200,
        body: searchBody(0),
        headers: {
          "x-ratelimit-limit": "5000",
          "x-ratelimit-remaining": "4900",
          "x-ratelimit-reset": "1735689600",
        },
      },
    ]);
    const client = new AdsClient({ apiToken: "tok", fetch, maxAttempts: 1 });
    await client.search.query("stars");
    const info = client.rateLimitStatus();
    expect(info.present).toBe(true);
    expect(info.remaining).toBe(4900);
  });
});
