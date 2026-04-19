/** ADS /search/query and /search/bigquery. */
import { decodeError, validationError } from "../errors/errors.js";
import type { HttpClient } from "../http/client.js";
import type { RateLimitInfo } from "../http/ratelimit.js";
import { Query } from "../query/query.js";

export type Doc = Record<string, unknown>;

export interface FacetEntry {
  readonly value: string;
  readonly count: number;
}

export interface SearchResponse {
  numFound: number;
  start: number;
  docs: Doc[];
  facets: Record<string, FacetEntry[]>;
  highlights: Record<string, Record<string, string[]>>;
  nextCursorMark: string;
  qtime: number;
  rateLimit: RateLimitInfo;
}

export interface SearchOptions {
  readonly fields?: string[];
  readonly sort?: string;
  readonly rows?: number;
  readonly start?: number;
  readonly highlight?: boolean;
  readonly facets?: string[];
  readonly extra?: Record<string, string>;
  readonly signal?: AbortSignal;
}

interface WireSearchEnvelope {
  responseHeader?: { QTime?: number };
  response?: { numFound?: number; start?: number; docs?: Doc[] };
  facet_counts?: { facet_fields?: Record<string, unknown[]> };
  highlighting?: Record<string, Record<string, string[]>>;
  nextCursorMark?: string;
}

const DEFAULT_FIELDS = ["bibcode", "title", "author", "year", "abstract"];
const EMPTY_RATE_LIMIT: RateLimitInfo = { limit: 0, remaining: 0, resetAt: 0, present: false };

export class SearchService {
  constructor(private readonly http: HttpClient) {}

  async query(q: string | Query, opts: SearchOptions = {}): Promise<SearchResponse> {
    const params = buildParams(q, opts);
    const httpResp = await this.http.do("GET", "/search/query", {
      params: paramsToRecord(params),
      ...(opts.signal !== undefined ? { signal: opts.signal } : {}),
    });
    const resp = parseWireResponse(httpResp.body);
    resp.rateLimit = httpResp.rateLimit;
    return resp;
  }

  async bigquery(bibcodes: string[], opts: SearchOptions = {}): Promise<SearchResponse> {
    if (bibcodes.length === 0) throw validationError("Bigquery requires at least one bibcode");
    const fl = opts.fields ?? DEFAULT_FIELDS;
    const rows = Math.min(
      opts.rows !== undefined && opts.rows > 0 ? opts.rows : bibcodes.length,
      2000,
    );
    const params = new URLSearchParams({
      q: "*:*",
      fl: fl.join(","),
      rows: rows.toString(),
      start: (opts.start ?? 0).toString(),
    });
    const body = new TextEncoder().encode("bibcode\n" + bibcodes.join("\n"));
    const r = await this.http.do("POST", "/search/bigquery", {
      params: paramsToRecord(params),
      rawBody: body,
      contentType: "big-query/csv",
      ...(opts.signal !== undefined ? { signal: opts.signal } : {}),
    });
    return parseWireResponse(r.body);
  }

  async citations(bibcodes: string[], opts: SearchOptions = {}): Promise<SearchResponse> {
    if (bibcodes.length === 0) throw validationError("Citations requires at least one bibcode");
    return this.query(bibcodes.map((b) => `citations(${b})`).join(" OR "), opts);
  }

  async references(bibcodes: string[], opts: SearchOptions = {}): Promise<SearchResponse> {
    if (bibcodes.length === 0) throw validationError("References requires at least one bibcode");
    return this.query(bibcodes.map((b) => `references(${b})`).join(" OR "), opts);
  }

  async trending(q: string, opts: SearchOptions = {}): Promise<SearchResponse> {
    return this.query(`trending(${q})`, opts);
  }

  stream(q: string | Query, opts: SearchOptions = {}): SearchIterator {
    const pageSize = opts.rows !== undefined && opts.rows > 0 ? opts.rows : 200;
    return new SearchIterator(this, q, { ...opts, rows: pageSize });
  }
}

export class SearchIterator implements AsyncIterable<Doc> {
  private buf: Doc[] = [];
  private bufIdx = 0;
  private cursor = "*";
  private done = false;
  private lastRateLimit: RateLimitInfo | undefined;

  constructor(
    private readonly svc: SearchService,
    private readonly q: string | Query,
    private readonly opts: SearchOptions,
  ) {}

  get rateLimit(): RateLimitInfo | undefined {
    return this.lastRateLimit;
  }

  async *[Symbol.asyncIterator](): AsyncIterator<Doc> {
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    while (true) {
      for (const doc of this.buf.slice(this.bufIdx)) {
        yield doc;
        this.bufIdx++;
      }
      this.bufIdx = this.buf.length;
      if (this.done) return;

      const qWithCursor = this.q instanceof Query ? this.q.cursor(this.cursor) : this.q;
      const extra =
        this.q instanceof Query
          ? undefined
          : { ...(this.opts.extra ?? {}), cursorMark: this.cursor };

      const resp = await this.svc.query(qWithCursor, {
        ...this.opts,
        ...(extra !== undefined ? { extra } : {}),
      });
      this.lastRateLimit = resp.rateLimit;

      if (resp.docs.length === 0) return;

      if (resp.nextCursorMark === "" || resp.nextCursorMark === this.cursor) {
        this.buf = resp.docs;
        this.bufIdx = 0;
        this.done = true;
        for (const doc of this.buf.slice(this.bufIdx)) {
          yield doc;
          this.bufIdx++;
        }
        return;
      }

      this.cursor = resp.nextCursorMark;
      this.buf = resp.docs;
      this.bufIdx = 0;
    }
  }
}

function buildParams(q: string | Query, opts: SearchOptions): URLSearchParams {
  if (q instanceof Query) {
    const sp = q.toParams();
    if (opts.fields !== undefined) sp.set("fl", opts.fields.join(","));
    if (opts.sort !== undefined && opts.sort.length > 0) sp.set("sort", opts.sort);
    if (opts.rows !== undefined && opts.rows >= 0) sp.set("rows", opts.rows.toString());
    for (const [k, v] of Object.entries(opts.extra ?? {})) sp.set(k, v);
    return sp;
  }
  const fl = opts.fields ?? DEFAULT_FIELDS;
  const rows = opts.rows !== undefined && opts.rows >= 0 ? opts.rows : 10;
  const sp = new URLSearchParams({
    q,
    fl: fl.join(","),
    rows: rows.toString(),
    start: (opts.start ?? 0).toString(),
  });
  if (opts.sort !== undefined && opts.sort.length > 0) sp.set("sort", opts.sort);
  if (opts.highlight === true) sp.set("hl", "true");
  if (opts.facets !== undefined && opts.facets.length > 0) {
    sp.set("facet", "true");
    for (const f of opts.facets) sp.append("facet.field", f);
  }
  for (const [k, v] of Object.entries(opts.extra ?? {})) sp.set(k, v);
  return sp;
}

function paramsToRecord(sp: URLSearchParams): Record<string, string> {
  const out: Record<string, string> = {};
  sp.forEach((v, k) => {
    out[k] = v;
  });
  return out;
}

function isPlainObject(v: unknown): v is WireSearchEnvelope {
  return typeof v === "object" && v !== null;
}

function parseWireResponse(raw: unknown): SearchResponse {
  if (!isPlainObject(raw)) {
    throw decodeError(new Error("unexpected search response shape"));
  }
  const response = raw.response ?? {};
  return {
    numFound: response.numFound ?? 0,
    start: response.start ?? 0,
    docs: response.docs ?? [],
    facets: parseFacets(raw.facet_counts?.facet_fields),
    highlights: raw.highlighting ?? {},
    nextCursorMark: raw.nextCursorMark ?? "",
    qtime: raw.responseHeader?.QTime ?? 0,
    rateLimit: EMPTY_RATE_LIMIT,
  };
}

function parseFacets(raw?: Record<string, unknown[]>): Record<string, FacetEntry[]> {
  if (raw === undefined) return {};
  const out: Record<string, FacetEntry[]> = {};
  for (const [field, flat] of Object.entries(raw)) {
    const entries: FacetEntry[] = [];
    for (let i = 0; i + 1 < flat.length; i += 2) {
      const value = flat[i];
      const count = flat[i + 1];
      if (typeof value === "string" && typeof count === "number") {
        entries.push({ value, count });
      }
    }
    out[field] = entries;
  }
  return out;
}
