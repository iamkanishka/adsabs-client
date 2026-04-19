import { describe, it, expect } from "vitest";
import {
  AdsClient,
  asyncMap,
  exportAll,
  fetchMetrics,
  resolveUrls,
  searchAll,
} from "../src/index.js";
import { ExportFormat } from "../src/export/export.js";
import { ErrorKind } from "../src/errors/errors.js";
import { makeFetch, searchBody } from "./helpers.js";

const BIBCODE = "2016PhRvL.116f1102A";
const DOC = { bibcode: BIBCODE };

const METRICS_BODY = {
  "basic stats": { "total citations": 100 },
  "citation stats": {},
  histograms: {},
  indicators: { h: 5 },
  "time series": {},
  "skipped bibcodes": [],
};

function makeClient(responses: Parameters<typeof makeFetch>[0]) {
  const { fetch } = makeFetch(responses);
  const client = new AdsClient({
    apiToken: "test",
    fetch,
    maxAttempts: 1,
    baseBackoffMs: 0,
  });
  return client;
}

// ─── searchAll ────────────────────────────────────────────────────────────────

describe("searchAll", () => {
  it("runs multiple queries concurrently and returns in order", async () => {
    const client = makeClient([
      { status: 200, body: searchBody(10, [DOC]) },
      { status: 200, body: searchBody(20, [DOC, DOC]) },
      { status: 200, body: searchBody(30) },
    ]);
    const queries = ["black holes", "neutron stars", "pulsars"];
    const results = await searchAll(client.search, queries);

    expect(results).toHaveLength(3);
    expect(results[0]!.query).toBe("black holes");
    expect(results[0]!.result?.numFound).toBe(10);
    expect(results[1]!.query).toBe("neutron stars");
    expect(results[2]!.query).toBe("pulsars");
  });

  it("captures errors per-query without failing others", async () => {
    const client = makeClient([
      { status: 200, body: searchBody(5) },
      { status: 500, body: { error: "oops" } },
      { status: 200, body: searchBody(3) },
    ]);
    const results = await searchAll(client.search, ["q1", "q2", "q3"], {
      maxConcurrency: 1,
    });
    expect(results[0]!.error).toBeNull();
    expect(results[1]!.error).toBeTruthy();
    expect((results[1]!.error as { kind: string }).kind).toBe(ErrorKind.Server);
    expect(results[2]!.error).toBeNull();
  });

  it("returns empty array for empty input", async () => {
    const client = makeClient([]);
    const results = await searchAll(client.search, []);
    expect(results).toEqual([]);
  });

  it("respects maxConcurrency", async () => {
    // With maxConcurrency=1 and sequential responses, order is preserved
    const client = makeClient([
      { status: 200, body: searchBody(1) },
      { status: 200, body: searchBody(2) },
    ]);
    const results = await searchAll(client.search, ["a", "b"], {
      maxConcurrency: 1,
    });
    expect(results[0]!.result?.numFound).toBe(1);
    expect(results[1]!.result?.numFound).toBe(2);
  });
});

// ─── fetchMetrics ─────────────────────────────────────────────────────────────

describe("fetchMetrics", () => {
  it("fetches metrics for multiple groups concurrently", async () => {
    const client = makeClient([
      { status: 200, body: METRICS_BODY },
      { status: 200, body: METRICS_BODY },
    ]);
    const groups = [[BIBCODE], ["2019ApJ...882L..24A"]];
    const results = await fetchMetrics(client.metrics, groups);

    expect(results).toHaveLength(2);
    expect(results[0]!.group).toEqual([BIBCODE]);
    expect(results[0]!.result?.indicators?.["h"]).toBe(5);
    expect(results[1]!.error).toBeNull();
  });

  it("captures errors per group", async () => {
    const client = makeClient([
      { status: 200, body: METRICS_BODY },
      { status: 500, body: {} },
    ]);
    const results = await fetchMetrics(client.metrics, [[BIBCODE], ["bad"]], { maxConcurrency: 1 });
    expect(results[0]!.error).toBeNull();
    expect(results[1]!.error).toBeTruthy();
  });

  it("returns empty array for empty input", async () => {
    const client = makeClient([]);
    const results = await fetchMetrics(client.metrics, []);
    expect(results).toEqual([]);
  });
});

// ─── exportAll ────────────────────────────────────────────────────────────────

describe("exportAll", () => {
  it("concatenates export results with newline", async () => {
    const client = makeClient([
      { status: 200, body: { export: "@article{a}" } },
      { status: 200, body: { export: "@article{b}" } },
    ]);
    const combined = await exportAll(
      client.export,
      [[BIBCODE], ["2019ApJ...882L..24A"]],
      ExportFormat.BibTeX,
      { maxConcurrency: 1 },
    );
    expect(combined).toContain("@article{a}");
    expect(combined).toContain("@article{b}");
  });

  it("throws AggregateError when any group fails", async () => {
    const client = makeClient([
      { status: 200, body: { export: "@article{a}" } },
      { status: 500, body: {} },
    ]);
    await expect(
      exportAll(client.export, [[BIBCODE], ["bad"]], ExportFormat.BibTeX, { maxConcurrency: 1 }),
    ).rejects.toBeInstanceOf(AggregateError);
  });

  it("returns empty string for empty groups", async () => {
    const client = makeClient([]);
    const result = await exportAll(client.export, [], ExportFormat.BibTeX);
    expect(result).toBe("");
  });
});

// ─── resolveUrls ─────────────────────────────────────────────────────────────

describe("resolveUrls", () => {
  it("resolves full-text URLs for multiple bibcodes", async () => {
    const client = makeClient([
      {
        status: 200,
        body: {
          resolved: { url: "https://journals.aps.org/prl/abstract/10.1103/PhysRevLett.116.061102" },
        },
      },
      { status: 200, body: { resolved: { url: "https://arxiv.org/abs/1902.01419" } } },
    ]);
    const results = await resolveUrls(client.resolver, [BIBCODE, "2019ApJ...882L..24A"], {
      maxConcurrency: 1,
    });
    expect(results[0]!.bibcode).toBe(BIBCODE);
    expect(results[0]!.url).toContain("journals.aps.org");
    expect(results[1]!.url).toContain("arxiv.org");
  });

  it("captures resolution errors per bibcode", async () => {
    const client = makeClient([
      { status: 200, body: { resolved: { url: "https://journals.aps.org" } } },
      { status: 404, body: {} },
    ]);
    const results = await resolveUrls(client.resolver, [BIBCODE, "bad_code"], {
      maxConcurrency: 1,
    });
    expect(results[0]!.error).toBeNull();
    expect(results[1]!.error).toBeTruthy();
    expect(results[1]!.url).toBe("");
  });
});

// ─── asyncMap ─────────────────────────────────────────────────────────────────

describe("asyncMap", () => {
  it("applies fn to each item and returns results in order", async () => {
    const items = [1, 2, 3];
    const results = await asyncMap(items, async (n) => n * 2);
    expect(results.map((r) => r.result)).toEqual([2, 4, 6]);
    expect(results.map((r) => r.item)).toEqual([1, 2, 3]);
  });

  it("captures errors without stopping", async () => {
    const results = await asyncMap(
      [1, 2, 3],
      async (n) => {
        if (n === 2) throw new Error("fail");
        return n;
      },
      { maxConcurrency: 1 },
    );
    expect(results[0]!.error).toBeNull();
    expect(results[1]!.error).toBeInstanceOf(Error);
    expect(results[2]!.error).toBeNull();
  });

  it("returns empty array for empty input", async () => {
    const results = await asyncMap<number, number>([], async (n) => n);
    expect(results).toEqual([]);
  });

  it("passes signal to fn", async () => {
    const ctrl = new AbortController();
    const received: Array<AbortSignal | undefined> = [];
    await asyncMap(
      [1],
      async (_n, signal) => {
        received.push(signal);
        return 0;
      },
      { signal: ctrl.signal },
    );
    expect(received[0]).toBe(ctrl.signal);
  });
});
