/**
 * Tests for: journals, resolver, objects, oracle, vis,
 *             accounts, citationhelper, feedback
 */
import { describe, it, expect, vi } from "vitest";
import { AdsClient, LinkType } from "../src/index.js";
import { ErrorKind } from "../src/errors/errors.js";
import { makeFetch, RATE_LIMIT_HEADERS, searchBody } from "./helpers.js";

const BIBCODE = "2016PhRvL.116f1102A";

function makeClient(responses: Parameters<typeof makeFetch>[0]) {
  const { fetch, calls } = makeFetch(responses);
  const client = new AdsClient({ apiToken: "test", fetch, maxAttempts: 1 });
  return { client, calls };
}

// ─── Journals ────────────────────────────────────────────────────────────────

describe("JournalsService", () => {
  it("summary() GETs /journals/summary/:bibstem", async () => {
    const { client, calls } = makeClient([
      { status: 200, body: { summary: { master: { journal_name: "ApJ" } } } },
    ]);
    await client.journals.summary("ApJ");
    expect(calls[0]!.url).toContain("/journals/summary/ApJ");
  });

  it("summary() URL-encodes bibstem", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.journals.summary("A&A");
    expect(calls[0]!.url).toContain("A%26A");
  });

  it("journal() GETs /journals/journal/:bibstem", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.journals.journal("ApJ");
    expect(calls[0]!.url).toContain("/journals/journal/ApJ");
  });

  it("volume() GETs correct path", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.journals.volume("ApJ", "900");
    expect(calls[0]!.url).toContain("/journals/volume/ApJ/900");
  });

  it("byIssn() GETs correct path", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.journals.byIssn("0004-637X");
    expect(calls[0]!.url).toContain("/journals/issn/0004-637X");
  });

  it("holdings() GETs correct path", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.journals.holdings("Icar");
    expect(calls[0]!.url).toContain("/journals/holdings/Icar");
  });

  it("list() sends rows and start params", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.journals.list({ rows: 50, start: 0 });
    expect(calls[0]!.url).toContain("rows=50");
    expect(calls[0]!.url).toContain("start=0");
  });

  it("list() defaults rows to 100", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.journals.list();
    expect(calls[0]!.url).toContain("rows=100");
  });
});

// ─── Resolver ────────────────────────────────────────────────────────────────

describe("ResolverService", () => {
  it("resolve() GETs /resolver/:bibcode", async () => {
    const { client, calls } = makeClient([{ status: 200, body: { links: { count: 5 } } }]);
    await client.resolver.resolve(BIBCODE);
    expect(calls[0]!.url).toContain(`/resolver/${encodeURIComponent(BIBCODE)}`);
  });

  it("resolveType() validates link type", async () => {
    const { client } = makeClient([]);
    await expect(
      // @ts-expect-error intentionally invalid type
      client.resolver.resolveType(BIBCODE, "invalid_type"),
    ).rejects.toMatchObject({ kind: ErrorKind.Validation });
  });

  it.each(Object.values(LinkType))("resolveType accepts '%s'", async (lt) => {
    const { client, calls } = makeClient([
      { status: 200, body: { resolved: { url: "https://example.com" } } },
    ]);
    await client.resolver.resolveType(BIBCODE, lt as LinkType);
    expect(calls[0]!.url).toContain(`/${lt}`);
  });

  it("fullTextUrl() extracts url from resolved", async () => {
    const { client } = makeClient([
      {
        status: 200,
        body: {
          resolved: { url: "https://journals.aps.org/prl/abstract/10.1103/PhysRevLett.116.061102" },
        },
      },
    ]);
    const url = await client.resolver.fullTextUrl(BIBCODE);
    expect(url).toContain("journals.aps.org");
  });

  it("fullTextUrl() throws when url missing", async () => {
    const { client } = makeClient([{ status: 200, body: { resolved: {} } }]);
    await expect(client.resolver.fullTextUrl(BIBCODE)).rejects.toMatchObject({
      kind: ErrorKind.Validation,
    });
  });

  it("preprintUrl() extracts arXiv URL", async () => {
    const { client } = makeClient([
      { status: 200, body: { resolved: { url: "https://arxiv.org/abs/1602.03837" } } },
    ]);
    const url = await client.resolver.preprintUrl(BIBCODE);
    expect(url).toContain("arxiv.org");
  });

  it("resolve() throws validation for empty bibcode", async () => {
    const { client } = makeClient([]);
    await expect(client.resolver.resolve("")).rejects.toMatchObject({
      kind: ErrorKind.Validation,
    });
  });
});

// ─── Objects ─────────────────────────────────────────────────────────────────

describe("ObjectsService", () => {
  it("resolve() GETs /objects/:name URL-encoded", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.objects.resolve("Sgr A*");
    expect(calls[0]!.url).toContain("Sgr");
    expect(calls[0]!.url).toContain("A%2A");
  });

  it("resolve() throws validation for empty name", async () => {
    const { client } = makeClient([]);
    await expect(client.objects.resolve("")).rejects.toMatchObject({
      kind: ErrorKind.Validation,
    });
  });

  it("query() sends query param", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.objects.query("M31");
    expect(calls[0]!.url).toContain("query=M31");
  });

  it("query() sends source when provided", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.objects.query("M31", { source: "simbad" });
    expect(calls[0]!.url).toContain("source=simbad");
  });

  it("resolveMany() POSTs objects array", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.objects.resolveMany(["M31", "Crab Nebula"]);
    expect(calls[0]!.method).toBe("POST");
    expect((calls[0]!.body as Record<string, unknown>)["objects"]).toEqual(["M31", "Crab Nebula"]);
  });

  it("resolveMany() throws validation for empty array", async () => {
    const { client } = makeClient([]);
    await expect(client.objects.resolveMany([])).rejects.toMatchObject({
      kind: ErrorKind.Validation,
    });
  });
});

// ─── Oracle ───────────────────────────────────────────────────────────────────

describe("OracleService", () => {
  it("alsoRead() GETs /oracle/alsoread with comma-joined bibcodes", async () => {
    const { client, calls } = makeClient([{ status: 200, body: { bibcodes: [] } }]);
    await client.oracle.alsoRead([BIBCODE, "2019ApJ...882L..24A"]);
    expect(calls[0]!.url).toContain("/oracle/alsoread");
    expect(calls[0]!.url).toContain("bibcodes=");
    expect(calls[0]!.url).toContain("%2C"); // comma-encoded
  });

  it("alsoRead() sends rows when provided", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.oracle.alsoRead([BIBCODE], { rows: 25 });
    expect(calls[0]!.url).toContain("rows=25");
  });

  it("alsoRead() throws validation for empty bibcodes", async () => {
    const { client } = makeClient([]);
    await expect(client.oracle.alsoRead([])).rejects.toMatchObject({
      kind: ErrorKind.Validation,
    });
  });

  it("matchDocument() POSTs title and abstract", async () => {
    const { client, calls } = makeClient([
      { status: 200, body: { match: [{ bibcode: BIBCODE, score: 0.99 }] } },
    ]);
    await client.oracle.matchDocument({
      title: "Gravitational wave detection",
      abstract: "LIGO detected a signal",
    });
    const body = calls[0]!.body as Record<string, unknown>;
    expect(body["title"]).toBe("Gravitational wave detection");
    expect(body["abstract"]).toBe("LIGO detected a signal");
  });

  it("matchDocument() includes authors when provided", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.oracle.matchDocument({
      title: "Test",
      authors: ["Abbott, B.P.", "Abbott, R."],
    });
    expect((calls[0]!.body as Record<string, unknown>)["author"]).toEqual([
      "Abbott, B.P.",
      "Abbott, R.",
    ]);
  });

  it("matchDocument() throws validation without title or abstract", async () => {
    const { client } = makeClient([]);
    await expect(client.oracle.matchDocument({})).rejects.toMatchObject({
      kind: ErrorKind.Validation,
    });
  });
});

// ─── Vis ──────────────────────────────────────────────────────────────────────

describe("VisService", () => {
  it("authorNetwork() POSTs to /vis/author-network", async () => {
    const { client, calls } = makeClient([
      { status: 200, body: { data: { nodes: [], links: [] } } },
    ]);
    await client.vis.authorNetwork([BIBCODE]);
    expect(calls[0]!.method).toBe("POST");
    expect(calls[0]!.url).toContain("/vis/author-network");
    expect((calls[0]!.body as Record<string, unknown>)["bibcodes"]).toEqual([BIBCODE]);
  });

  it("authorNetwork() sends maxAuthor when provided", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.vis.authorNetwork([BIBCODE], { maxAuthors: 50 });
    expect((calls[0]!.body as Record<string, unknown>)["maxauthor"]).toBe(50);
  });

  it("authorNetwork() throws validation for empty bibcodes", async () => {
    const { client } = makeClient([]);
    await expect(client.vis.authorNetwork([])).rejects.toMatchObject({
      kind: ErrorKind.Validation,
    });
  });

  it("paperNetwork() POSTs to /vis/paper-network", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.vis.paperNetwork([BIBCODE]);
    expect(calls[0]!.url).toContain("/vis/paper-network");
  });

  it("wordCloud() POSTs to /vis/word-cloud with numwords", async () => {
    const { client, calls } = makeClient([
      { status: 200, body: { words: [{ text: "black hole", size: 42 }] } },
    ]);
    await client.vis.wordCloud([BIBCODE], { numWords: 50 });
    expect(calls[0]!.url).toContain("/vis/word-cloud");
    expect((calls[0]!.body as Record<string, unknown>)["numwords"]).toBe(50);
  });

  it("wordCloud() throws validation for empty bibcodes", async () => {
    const { client } = makeClient([]);
    await expect(client.vis.wordCloud([])).rejects.toMatchObject({
      kind: ErrorKind.Validation,
    });
  });
});

// ─── Accounts ────────────────────────────────────────────────────────────────

describe("AccountsService", () => {
  it("check() returns authenticated=true on success", async () => {
    const { client } = makeClient([
      { status: 200, body: searchBody(0), headers: RATE_LIMIT_HEADERS },
    ]);
    const status = await client.accounts.check();
    expect(status.authenticated).toBe(true);
    expect(status.rateLimit.present).toBe(true);
    expect(status.rateLimit.remaining).toBe(4980);
  });

  it("check() sends rows=0 probe", async () => {
    const { client, calls } = makeClient([{ status: 200, body: searchBody(0) }]);
    await client.accounts.check();
    expect(calls[0]!.url).toContain("rows=0");
    expect(calls[0]!.url).toContain("fl=id");
  });

  it("check() throws AdsError Unauthorized on 401", async () => {
    const { client } = makeClient([{ status: 401, body: {} }]);
    await expect(client.accounts.check()).rejects.toMatchObject({
      kind: ErrorKind.Unauthorized,
    });
  });

  it("validateToken() resolves undefined on valid token", async () => {
    const { client } = makeClient([{ status: 200, body: searchBody(0) }]);
    await expect(client.accounts.validateToken()).resolves.toBeUndefined();
  });

  it("rateLimitStatus() returns zero Info before any request", () => {
    const { client } = makeClient([]);
    const info = client.accounts.rateLimitStatus();
    expect(info.present).toBe(false);
  });

  it("rateLimitStatus() reflects tracker after a request", async () => {
    const { client } = makeClient([
      { status: 200, body: searchBody(0), headers: RATE_LIMIT_HEADERS },
    ]);
    await client.accounts.check();
    const info = client.accounts.rateLimitStatus();
    expect(info.present).toBe(true);
    expect(info.remaining).toBe(4980);
  });

  it("onRateLimitWarning fires when quota drops below threshold", async () => {
    const warn = vi.fn();
    const { fetch } = makeFetch([
      { status: 200, body: searchBody(0), headers: RATE_LIMIT_HEADERS },
      {
        status: 200,
        body: searchBody(0),
        headers: { "x-ratelimit-remaining": "50", "x-ratelimit-limit": "5000" },
      },
    ]);
    const client = new AdsClient({
      apiToken: "test",
      fetch,
      maxAttempts: 1,
      rateLimitWarnThreshold: 100,
      onRateLimitWarning: warn,
    });
    await client.accounts.check(); // remaining=4980, no warning
    await client.accounts.check(); // remaining=50, fires warning
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]![0].remaining).toBe(50);
  });
});

// ─── CitationHelper ───────────────────────────────────────────────────────────

describe("CitationHelperService", () => {
  it("suggest() POSTs to /citation_helper with bibcodes", async () => {
    const { client, calls } = makeClient([
      { status: 200, body: { results: [{ bibcode: BIBCODE, score: 0.95 }] } },
    ]);
    await client.citationHelper.suggest({ references: [BIBCODE] });
    expect(calls[0]!.method).toBe("POST");
    expect(calls[0]!.url).toContain("/citation_helper");
    expect((calls[0]!.body as Record<string, unknown>)["bibcodes"]).toEqual([BIBCODE]);
  });

  it("suggest() includes title when provided", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.citationHelper.suggest({
      references: [BIBCODE],
      title: "My Paper",
    });
    expect((calls[0]!.body as Record<string, unknown>)["title"]).toBe("My Paper");
  });

  it("suggest() includes abstract when provided", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.citationHelper.suggest({
      references: [BIBCODE],
      abstract: "We study...",
    });
    expect((calls[0]!.body as Record<string, unknown>)["abstract"]).toBe("We study...");
  });

  it("suggest() omits optional fields when not provided", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.citationHelper.suggest({ references: [BIBCODE] });
    const body = calls[0]!.body as Record<string, unknown>;
    expect(body["title"]).toBeUndefined();
    expect(body["abstract"]).toBeUndefined();
  });

  it("suggest() throws validation for empty references", async () => {
    const { client } = makeClient([]);
    await expect(client.citationHelper.suggest({ references: [] })).rejects.toMatchObject({
      kind: ErrorKind.Validation,
    });
  });
});

// ─── Feedback ─────────────────────────────────────────────────────────────────

describe("FeedbackService", () => {
  const VALID_OPTS = {
    name: "Dr. Smith",
    email: "smith@example.com",
    subject: "Missing author",
    body: "Author X is missing.",
  };

  it("submit() POSTs to /feedback/userfeedback", async () => {
    const { client, calls } = makeClient([{ status: 200, body: { success: true } }]);
    await client.feedback.submit(VALID_OPTS);
    expect(calls[0]!.method).toBe("POST");
    expect(calls[0]!.url).toContain("/feedback/userfeedback");
  });

  it("submit() sends all required fields", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.feedback.submit(VALID_OPTS);
    const b = calls[0]!.body as Record<string, unknown>;
    expect(b["name"]).toBe("Dr. Smith");
    expect(b["email"]).toBe("smith@example.com");
    expect(b["subject"]).toBe("Missing author");
    expect(b["body"]).toBe("Author X is missing.");
  });

  it("submit() defaults origin to 'adsabs-client'", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.feedback.submit(VALID_OPTS);
    expect((calls[0]!.body as Record<string, unknown>)["origin"]).toBe("adsabs-client");
  });

  it("submit() uses custom origin when provided", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.feedback.submit({ ...VALID_OPTS, origin: "my_app" });
    expect((calls[0]!.body as Record<string, unknown>)["origin"]).toBe("my_app");
  });

  it("submit() includes bibcode when provided", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.feedback.submit({ ...VALID_OPTS, bibcode: BIBCODE });
    expect((calls[0]!.body as Record<string, unknown>)["bibcode"]).toBe(BIBCODE);
  });

  it("submit() throws validation when name missing", async () => {
    const { client } = makeClient([]);
    await expect(client.feedback.submit({ ...VALID_OPTS, name: "" })).rejects.toMatchObject({
      kind: ErrorKind.Validation,
    });
  });

  it("submit() throws validation when email missing", async () => {
    const { client } = makeClient([]);
    await expect(client.feedback.submit({ ...VALID_OPTS, email: "" })).rejects.toMatchObject({
      kind: ErrorKind.Validation,
    });
  });

  it("submit() error message lists all missing fields", async () => {
    const { client } = makeClient([]);
    const err = await client.feedback
      .submit({ name: "", email: "", subject: "", body: "" })
      .catch((e) => e);
    expect(err.message).toContain("name");
    expect(err.message).toContain("email");
    expect(err.message).toContain("subject");
    expect(err.message).toContain("body");
  });
});
