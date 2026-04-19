import { describe, it, expect } from "vitest";
import { AdsClient, PaginationService } from "../src/index.js";
import { makeFetch, searchBody } from "./helpers.js";

const BIBCODE = "2016PhRvL.116f1102A";
const DOC = { bibcode: BIBCODE };

function makeClient(responses: Parameters<typeof makeFetch>[0]) {
  const { fetch, calls } = makeFetch(responses);
  const client = new AdsClient({
    apiToken: "test",
    fetch,
    maxAttempts: 1,
    baseBackoffMs: 0,
  });
  return { client, calls };
}

describe("PaginationService.count", () => {
  it("sends rows=0 and returns numFound", async () => {
    const { client, calls } = makeClient([{ status: 200, body: searchBody(42) }]);
    const n = await client.pagination.count("black holes");
    expect(n).toBe(42);
    expect(calls[0]!.url).toContain("rows=0");
  });

  it("returns 0 for empty result", async () => {
    const { client } = makeClient([{ status: 200, body: searchBody(0) }]);
    const n = await client.pagination.count("nothing");
    expect(n).toBe(0);
  });
});

describe("PaginationService.needsCursor (static)", () => {
  it("returns false for ≤ 10000", () => {
    expect(PaginationService.needsCursor(10_000)).toBe(false);
    expect(PaginationService.needsCursor(0)).toBe(false);
  });

  it("returns true for > 10000", () => {
    expect(PaginationService.needsCursor(10_001)).toBe(true);
    expect(PaginationService.needsCursor(1_000_000)).toBe(true);
  });
});

describe("PaginationService.collectAll", () => {
  it("collects all docs across pages", async () => {
    // page 1: 3 docs, cursor advances
    // page 2: 2 docs, cursor unchanged → last page
    const page1 = searchBody(5, [DOC, DOC, DOC], "cursor_page2");
    const page2 = { ...searchBody(5, [DOC, DOC]), nextCursorMark: "cursor_page2" };

    const { client } = makeClient([
      { status: 200, body: page1 },
      { status: 200, body: page2 },
    ]);

    const docs = await client.pagination.collectAll("stars");
    expect(docs).toHaveLength(5);
  });

  it("respects maxResults cap", async () => {
    const page1 = searchBody(100, Array(50).fill(DOC), "cursor2");
    const page2 = { ...searchBody(100, Array(50).fill(DOC)), nextCursorMark: "cursor2" };

    const { client } = makeClient([
      { status: 200, body: page1 },
      { status: 200, body: page2 },
    ]);

    const docs = await client.pagination.collectAll("stars", { maxResults: 60 });
    expect(docs.length).toBeLessThanOrEqual(60);
  });

  it("returns empty array when no results", async () => {
    const { client } = makeClient([{ status: 200, body: searchBody(0) }]);
    const docs = await client.pagination.collectAll("nothing");
    expect(docs).toEqual([]);
  });

  it("uses custom rows (page size)", async () => {
    const { client, calls } = makeClient([{ status: 200, body: searchBody(0) }]);
    await client.pagination.collectAll("stars", { rows: 50 });
    expect(calls[0]!.url).toContain("rows=50");
  });
});

describe("PaginationService.pages", () => {
  it("yields one SearchResponse per page", async () => {
    const page1 = searchBody(6, [DOC, DOC, DOC], "c2");
    const page2 = { ...searchBody(6, [DOC, DOC, DOC]), nextCursorMark: "c2" };

    const { client } = makeClient([
      { status: 200, body: page1 },
      { status: 200, body: page2 },
    ]);

    const pages: unknown[] = [];
    for await (const page of client.pagination.pages("stars")) {
      pages.push(page);
    }
    expect(pages).toHaveLength(2);
  });

  it("each page carries docs array", async () => {
    const { client } = makeClient([{ status: 200, body: searchBody(2, [DOC, DOC], "") }]);
    for await (const page of client.pagination.pages("stars")) {
      expect(page.docs).toHaveLength(2);
    }
  });

  it("stops when maxResults is reached", async () => {
    // Each page has 10 docs; maxResults=15 → stop mid second page
    const page = (cursor: string) => searchBody(100, Array(10).fill(DOC), cursor);

    const { client } = makeClient([
      { status: 200, body: page("c2") },
      { status: 200, body: page("c2") }, // cursor unchanged → last
    ]);

    let totalDocs = 0;
    for await (const p of client.pagination.pages("stars", { maxResults: 15 })) {
      totalDocs += p.docs.length;
    }
    expect(totalDocs).toBeLessThanOrEqual(15);
  });

  it("terminates immediately on empty result", async () => {
    const { client } = makeClient([{ status: 200, body: searchBody(0) }]);
    const pages: unknown[] = [];
    for await (const page of client.pagination.pages("nothing")) {
      pages.push(page);
    }
    expect(pages).toHaveLength(0);
  });
});
