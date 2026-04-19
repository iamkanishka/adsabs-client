import { describe, it, expect } from "vitest";
import { AdsClient, MetricType, hIndex, gIndex, totalCitations } from "../src/index.js";
import { ErrorKind } from "../src/errors/errors.js";
import { makeFetch } from "./helpers.js";

const BIBCODES = ["2016PhRvL.116f1102A"];

function makeClient(responses: Parameters<typeof makeFetch>[0]) {
  const { fetch, calls } = makeFetch(responses);
  const client = new AdsClient({ apiToken: "test", fetch, maxAttempts: 1 });
  return { client, calls };
}

const METRICS_BODY = {
  "basic stats": { "number of papers": 3, "total citations": 13800 },
  "citation stats": { "average number of citations": 4600 },
  histograms: {},
  indicators: { h: 3, g: 3, i10: 3 },
  "time series": {},
  "skipped bibcodes": [],
};

describe("MetricsService", () => {
  it("fetch() POSTs to /metrics without types key", async () => {
    const { client, calls } = makeClient([{ status: 200, body: METRICS_BODY }]);
    await client.metrics.fetch(BIBCODES);
    expect(calls[0]!.url).toContain("/metrics");
    expect((calls[0]!.body as Record<string, unknown>)["types"]).toBeUndefined();
  });

  it("parses indicators correctly", async () => {
    const { client } = makeClient([{ status: 200, body: METRICS_BODY }]);
    const r = await client.metrics.fetch(BIBCODES);
    expect(r.indicators["h"]).toBe(3);
    expect(r.indicators["g"]).toBe(3);
    expect(r.indicators["i10"]).toBe(3);
  });

  it("parses basicStats with ADS space-key names", async () => {
    const { client } = makeClient([{ status: 200, body: METRICS_BODY }]);
    const r = await client.metrics.fetch(BIBCODES);
    expect(r.basicStats["number of papers"]).toBe(3);
    expect(r.basicStats["total citations"]).toBe(13800);
  });

  it("defaults to empty objects when keys missing", async () => {
    const { client } = makeClient([{ status: 200, body: {} }]);
    const r = await client.metrics.fetch(BIBCODES);
    expect(r.indicators).toEqual({});
    expect(r.basicStats).toEqual({});
    expect(r.skippedBibcodes).toEqual([]);
  });

  it.each([
    ["basic", MetricType.Basic, "basic"],
    ["citations", MetricType.Citations, "citations"],
    ["indicators", MetricType.Indicators, "indicators"],
    ["histograms", MetricType.Histograms, "histograms"],
    ["timeSeries", MetricType.TimeSeries, "timeseries"],
  ] as const)("%s() sends correct types key", async (_label, _type, typeStr) => {
    const { client, calls } = makeClient([{ status: 200, body: METRICS_BODY }]);
    // call the typed method via the mapped name
    const method = _label as keyof typeof client.metrics;
    await (client.metrics[method] as (b: string[]) => Promise<unknown>)(BIBCODES);
    expect(((calls[0]!.body as Record<string, unknown>)["types"] as string[])?.[0]).toBe(typeStr);
  });

  it("throws validation error for empty bibcodes", async () => {
    const { client } = makeClient([]);
    await expect(client.metrics.fetch([])).rejects.toMatchObject({
      kind: ErrorKind.Validation,
    });
  });

  it("skippedBibcodes is populated", async () => {
    const body = { ...METRICS_BODY, "skipped bibcodes": ["bad_code"] };
    const { client } = makeClient([{ status: 200, body }]);
    const r = await client.metrics.fetch(BIBCODES);
    expect(r.skippedBibcodes).toEqual(["bad_code"]);
  });
});

describe("metrics helper functions", () => {
  const resp = {
    basicStats: { "total citations": 13800 },
    citationStats: {},
    histograms: {},
    indicators: { h: 12, g: 15 },
    timeSeries: {},
    skippedBibcodes: [],
  };

  it("hIndex extracts h from indicators", () => {
    expect(hIndex(resp)).toBe(12);
  });

  it("gIndex extracts g from indicators", () => {
    expect(gIndex(resp)).toBe(15);
  });

  it("totalCitations extracts from basicStats", () => {
    expect(totalCitations(resp)).toBe(13800);
  });

  it("returns 0 for missing keys", () => {
    const empty = {
      basicStats: {},
      citationStats: {},
      histograms: {},
      indicators: {},
      timeSeries: {},
      skippedBibcodes: [],
    };
    expect(hIndex(empty)).toBe(0);
    expect(totalCitations(empty)).toBe(0);
  });
});
