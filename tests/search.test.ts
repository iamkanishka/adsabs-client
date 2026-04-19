import { describe, it, expect } from "vitest";
import { AdsClient } from "../src/index.js";
import { Query, SortDirection } from "../src/query/query.js";
import { ErrorKind } from "../src/errors/errors.js";
import { makeFetch, searchBody, RATE_LIMIT_HEADERS } from "./helpers.js";

function makeClient(responses: Parameters<typeof makeFetch>[0]) {
  const { fetch, calls } = makeFetch(responses);
  const client = new AdsClient({
    apiToken: "test-token",
    fetch,
    maxAttempts: 1,
    baseBackoffMs: 0,
  });
  return { client, calls };
}

const BIBCODE = "2016PhRvL.116f1102A";
const DOC = { bibcode: BIBCODE, title: ["GW detection"], citation_count: 8500 };

describe("SearchService.query", () => {
  it("returns parsed SearchResponse", async () => {
    const { client } = makeClient([{ status: 200, body: searchBody(42, [DOC]) }]);
    const r = await client.search.query("black holes");
    expect(r.numFound).toBe(42);
    expect(r.docs[0]!["bibcode"]).toBe(BIBCODE);
    expect(r.docs[0]!["citation_count"]).toBe(8500);
  });

  it("sends q, fl, rows, start params", async () => {
    const { client, calls } = makeClient([{ status: 200, body: searchBody(0) }]);
    await client.search.query("stars", { rows: 5, start: 10 });
    expect(calls[0]!.url).toContain("q=stars");
    expect(calls[0]!.url).toContain("rows=5");
    expect(calls[0]!.url).toContain("start=10");
  });

  it("sends rows=0 for count probe", async () => {
    const { client, calls } = makeClient([{ status: 200, body: searchBody(99) }]);
    await client.search.query("stars", { rows: 0 });
    expect(calls[0]!.url).toContain("rows=0");
  });

  it("accepts Query builder", async () => {
    const { client, calls } = makeClient([{ status: 200, body: searchBody(1) }]);
    const q = new Query()
      .author("Hawking, S")
      .yearRange(1970, 2018)
      .sort("citation_count", SortDirection.Desc)
      .rows(20);
    await client.search.query(q);
    expect(calls[0]!.url).toContain("Hawking");
    expect(calls[0]!.url).toContain("citation_count+desc");
  });

  it("sends facet params", async () => {
    const { client, calls } = makeClient([{ status: 200, body: searchBody(0) }]);
    await client.search.query("stars", { facets: ["author_facet"] });
    expect(calls[0]!.url).toContain("facet=true");
    expect(calls[0]!.url).toContain("facet.field=author_facet");
  });

  it("sends hl param when highlight=true", async () => {
    const { client, calls } = makeClient([{ status: 200, body: searchBody(0) }]);
    await client.search.query("pulsars", { highlight: true });
    expect(calls[0]!.url).toContain("hl=true");
  });

  it("parses facet_counts correctly", async () => {
    const body = {
      ...searchBody(2, [DOC]),
      facet_counts: {
        facet_fields: {
          author_facet: ["Abbott, B.P.", 5, "Hawking, S", 3],
        },
      },
    };
    const { client } = makeClient([{ status: 200, body }]);
    const r = await client.search.query("stars", { facets: ["author_facet"] });
    expect(r.facets["author_facet"]).toEqual([
      { value: "Abbott, B.P.", count: 5 },
      { value: "Hawking, S", count: 3 },
    ]);
  });

  it("attaches rateLimit from response headers", async () => {
    const { client } = makeClient([
      { status: 200, body: searchBody(1), headers: RATE_LIMIT_HEADERS },
    ]);
    const r = await client.search.query("stars");
    expect(r.rateLimit.present).toBe(true);
    expect(r.rateLimit.remaining).toBe(4980);
  });

  it("throws AdsError on 401", async () => {
    const { client } = makeClient([{ status: 401, body: { error: "bad token" } }]);
    await expect(client.search.query("stars")).rejects.toMatchObject({
      kind: ErrorKind.Unauthorized,
    });
  });

  it("throws AdsError on 429", async () => {
    const { client } = makeClient([{ status: 429, body: {}, headers: { "retry-after": "60" } }]);
    await expect(client.search.query("stars")).rejects.toMatchObject({
      kind: ErrorKind.RateLimited,
      retryAfterMs: 60_000,
    });
  });
});

describe("SearchService.bigquery", () => {
  it("POSTs to /search/bigquery with big-query/csv content type", async () => {
    const { client, calls } = makeClient([{ status: 200, body: searchBody(1, [DOC]) }]);
    await client.search.bigquery([BIBCODE]);
    expect(calls[0]!.method).toBe("POST");
    expect(calls[0]!.url).toContain("/search/bigquery");
    expect(calls[0]!.headers["content-type"]).toContain("big-query/csv");
  });

  it("throws validation error for empty bibcodes", async () => {
    const { client } = makeClient([]);
    await expect(client.search.bigquery([])).rejects.toMatchObject({
      kind: ErrorKind.Validation,
    });
  });

  it("caps rows at 2000", async () => {
    const { client, calls } = makeClient([{ status: 200, body: searchBody(1) }]);
    await client.search.bigquery(Array(3000).fill(BIBCODE));
    expect(calls[0]!.url).toContain("rows=2000");
  });
});

describe("SearchService.citations / references / trending", () => {
  it("citations builds citations() OR query", async () => {
    const { client, calls } = makeClient([{ status: 200, body: searchBody(0) }]);
    await client.search.citations([BIBCODE]);
    expect(calls[0]!.url).toContain(`citations%28${encodeURIComponent(BIBCODE)}%29`);
  });

  it("references builds references() OR query", async () => {
    const { client, calls } = makeClient([{ status: 200, body: searchBody(0) }]);
    await client.search.references([BIBCODE]);
    expect(calls[0]!.url).toContain("references");
  });

  it("trending wraps in trending()", async () => {
    const { client, calls } = makeClient([{ status: 200, body: searchBody(0) }]);
    await client.search.trending("neutron stars");
    expect(calls[0]!.url).toContain("trending");
  });

  it("citations throws validation for empty bibcodes", async () => {
    const { client } = makeClient([]);
    await expect(client.search.citations([])).rejects.toMatchObject({
      kind: ErrorKind.Validation,
    });
  });
});

describe("SearchService.stream (AsyncIterator)", () => {
  it("yields all docs across two pages", async () => {
    const page1 = searchBody(5, [DOC, DOC, DOC], "cursor_page2");
    const page2 = { ...searchBody(5, [DOC, DOC], "cursor_page2") }; // cursor unchanged → last page
    const { client } = makeClient([
      { status: 200, body: page1 },
      { status: 200, body: page2 },
    ]);

    const docs: unknown[] = [];
    for await (const doc of client.search.stream("grav waves")) {
      docs.push(doc);
    }
    expect(docs).toHaveLength(5);
  });

  it("terminates on empty docs page", async () => {
    const { client } = makeClient([{ status: 200, body: searchBody(0, []) }]);
    const docs: unknown[] = [];
    for await (const doc of client.search.stream("nothing")) docs.push(doc);
    expect(docs).toHaveLength(0);
  });

  it("terminates when cursor doesn't advance", async () => {
    const body = searchBody(2, [DOC, DOC], "*"); // cursor stays at *
    const { client } = makeClient([{ status: 200, body }]);
    const docs: unknown[] = [];
    for await (const doc of client.search.stream("stars", { rows: 200 })) {
      docs.push(doc);
    }
    expect(docs).toHaveLength(2);
  });

  it("propagates errors from underlying query", async () => {
    const { client } = makeClient([{ status: 500, body: {} }]);
    const iter = client.search.stream("stars");
    await expect(async () => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      for await (const _doc of iter) {
        /* drain */
      }
    }).rejects.toMatchObject({ kind: ErrorKind.Server });
  });

  it("accepts a Query builder", async () => {
    const { client, calls } = makeClient([{ status: 200, body: searchBody(1, [DOC], "*") }]);
    const q = new Query().author("Hawking").rows(50);
    const docs: unknown[] = [];
    for await (const doc of client.search.stream(q)) docs.push(doc);
    expect(calls[0]!.url).toContain("Hawking");
    expect(docs).toHaveLength(1);
  });
});
