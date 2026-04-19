/**
 * adsabs-client — A fully-featured, production-ready TypeScript client
 * for the SAO/NASA Astrophysics Data System (ADS) API v1.
 *
 * @packageDocumentation
 *
 * @example
 * ```ts
 * import { AdsClient } from 'adsabs-client';
 *
 * const client = new AdsClient({ apiToken: process.env.ADS_API_TOKEN! });
 * const resp = await client.search.query('black holes', { rows: 10 });
 * console.log(resp.numFound, resp.docs[0]);
 * ```
 */

import { HttpClient, type HttpClientConfig } from "./http/client.js";
import { RateLimitTracker, type RateLimitInfo } from "./http/ratelimit.js";
import { DEFAULT_RETRY, type RetryPolicy } from "./http/retry.js";

import { SearchService } from "./search/search.js";
import { ExportService } from "./export/export.js";
import { MetricsService } from "./metrics/metrics.js";
import { LibrariesService } from "./libraries/libraries.js";
import { JournalsService } from "./journals/journals.js";
import { ResolverService } from "./resolver/resolver.js";
import { ObjectsService } from "./objects/objects.js";
import { OracleService } from "./oracle/oracle.js";
import { VisService } from "./vis/vis.js";
import { AccountsService } from "./accounts/accounts.js";
import { CitationHelperService } from "./citationhelper/citationhelper.js";
import { FeedbackService } from "./feedback/feedback.js";
import { PaginationService } from "./pagination/pagination.js";

export const VERSION = "0.1.0";

// ─── Configuration ────────────────────────────────────────────────────────────

export interface AdsClientConfig {
  /**
   * Your ADS API bearer token.
   * Get yours at https://ui.adsabs.harvard.edu/user/settings/token
   */
  apiToken: string;

  /** ADS API base URL. Defaults to the production endpoint. */
  baseUrl?: string;

  /** Total number of request attempts (1 = no retries). Default: 4. */
  maxAttempts?: number;

  /** Initial exponential-backoff delay in ms. Default: 500. */
  baseBackoffMs?: number;

  /** Maximum backoff delay in ms. Default: 30 000. */
  maxBackoffMs?: number;

  /**
   * Fire when X-RateLimit-Remaining first drops below this threshold.
   * Default: 100.
   */
  rateLimitWarnThreshold?: number;

  /** Called on the first quota-low event. */
  onRateLimitWarning?: (info: RateLimitInfo) => void;

  /** Called before each retry sleep. */
  onRetry?: (attempt: number, reason: unknown, waitMs: number) => void;

  /** Custom `fetch` implementation (useful for testing/mocking). */
  fetch?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

  /** Custom User-Agent header value. */
  userAgent?: string;
}

// ─── Client ───────────────────────────────────────────────────────────────────

/**
 * The root ADS API client.
 *
 * Instantiate once and reuse across your application — the client is
 * safe for concurrent use.
 *
 * @example
 * ```ts
 * const client = new AdsClient({ apiToken: process.env.ADS_API_TOKEN! });
 *
 * // Search
 * const resp = await client.search.query('gravitational waves', { rows: 5 });
 *
 * // Stream all results lazily
 * for await (const doc of client.search.stream('neutron stars')) {
 *   console.log(doc['bibcode']);
 * }
 *
 * // Export to BibTeX
 * const bibtex = await client.export.bibtex(['2016PhRvL.116f1102A']);
 *
 * // Build a type-safe query
 * import { Query, SortDirection } from 'adsabs-client/query';
 * const q = new Query()
 *   .author('Hawking, S')
 *   .yearRange(1970, 2018)
 *   .sort('citation_count', SortDirection.Desc)
 *   .rows(20);
 * const r = await client.search.query(q);
 * ```
 */
export class AdsClient {
  /** /search/query and /search/bigquery */
  readonly search: SearchService;
  /** /export/:format */
  readonly export: ExportService;
  /** /metrics */
  readonly metrics: MetricsService;
  /** /biblib/* */
  readonly libraries: LibrariesService;
  /** /journals/* */
  readonly journals: JournalsService;
  /** /resolver/:bibcode */
  readonly resolver: ResolverService;
  /** /objects/* */
  readonly objects: ObjectsService;
  /** /oracle/* */
  readonly oracle: OracleService;
  /** /vis/* */
  readonly vis: VisService;
  /** Token validation and rate-limit status */
  readonly accounts: AccountsService;
  /** /citation_helper */
  readonly citationHelper: CitationHelperService;
  /** /feedback/userfeedback */
  readonly feedback: FeedbackService;
  /** Cursor/offset pagination helpers */
  readonly pagination: PaginationService;

  private readonly _tracker: RateLimitTracker;

  constructor(cfg: AdsClientConfig) {
    if (cfg.apiToken.length === 0) {
      throw new Error(
        "AdsClient: apiToken is required. " +
          "Get yours at https://ui.adsabs.harvard.edu/user/settings/token",
      );
    }

    const retry: RetryPolicy = {
      ...DEFAULT_RETRY,
      maxAttempts: cfg.maxAttempts ?? DEFAULT_RETRY.maxAttempts,
      baseBackoffMs: cfg.baseBackoffMs ?? DEFAULT_RETRY.baseBackoffMs,
      maxBackoffMs: cfg.maxBackoffMs ?? DEFAULT_RETRY.maxBackoffMs,
      ...(cfg.onRetry !== undefined ? { onRetry: cfg.onRetry } : {}),
    };

    this._tracker = new RateLimitTracker(cfg.rateLimitWarnThreshold ?? 100, cfg.onRateLimitWarning);

    const httpCfg: HttpClientConfig = {
      baseUrl: cfg.baseUrl ?? "https://api.adsabs.harvard.edu/v1",
      apiToken: cfg.apiToken,
      ...(cfg.userAgent !== undefined ? { userAgent: cfg.userAgent } : {}),
      ...(cfg.fetch !== undefined ? { fetch: cfg.fetch } : {}),
      retry,
      tracker: this._tracker,
    };

    const http = new HttpClient(httpCfg);

    this.search = new SearchService(http);
    this.export = new ExportService(http);
    this.metrics = new MetricsService(http);
    this.libraries = new LibrariesService(http);
    this.journals = new JournalsService(http);
    this.resolver = new ResolverService(http);
    this.objects = new ObjectsService(http);
    this.oracle = new OracleService(http);
    this.vis = new VisService(http);
    this.accounts = new AccountsService(http, this._tracker);
    this.citationHelper = new CitationHelperService(http);
    this.feedback = new FeedbackService(http);
    this.pagination = new PaginationService(this.search);
  }

  /** Return the most-recently-observed rate-limit quota. */
  rateLimitStatus(): RateLimitInfo {
    return this._tracker.status();
  }
}

// ─── Re-exports ───────────────────────────────────────────────────────────────

// Errors
export { AdsError, ErrorKind } from "./errors/errors.js";
export type {} from "./errors/errors.js";

// Rate limit
export type { RateLimitInfo } from "./http/ratelimit.js";

// Search
export type { Doc, FacetEntry, SearchResponse, SearchOptions } from "./search/search.js";
export { SearchIterator } from "./search/search.js";

// Export
export { ExportFormat } from "./export/export.js";
export type { ExportOptions } from "./export/export.js";

// Metrics
export { MetricType, hIndex, gIndex, totalCitations } from "./metrics/metrics.js";
export type { MetricsResponse } from "./metrics/metrics.js";

// Libraries
export { LibraryOperation } from "./libraries/libraries.js";
export type {
  Library,
  CreateLibraryOptions,
  GetLibraryOptions,
  SetOperationOptions,
} from "./libraries/libraries.js";

// Journals
export type { JournalListOptions } from "./journals/journals.js";

// Resolver
export { LinkType } from "./resolver/resolver.js";

// Objects
export type { ObjectQueryOptions } from "./objects/objects.js";

// Oracle
export type { AlsoReadOptions, MatchDocumentOptions } from "./oracle/oracle.js";

// Vis
export type { AuthorNetworkOptions, WordCloudOptions } from "./vis/vis.js";

// Accounts
export type { AccountStatus } from "./accounts/accounts.js";

// Citation helper
export type { CitationHelperOptions } from "./citationhelper/citationhelper.js";

// Feedback
export type { FeedbackOptions } from "./feedback/feedback.js";

// Pagination
export type { CollectOptions, PageOptions } from "./pagination/pagination.js";
export { PaginationService } from "./pagination/pagination.js";

// Async helpers (named exports — not a class)
export { searchAll, fetchMetrics, exportAll, resolveUrls, map as asyncMap } from "./async/async.js";
export type {
  AsyncOptions,
  SearchResult,
  MetricsResult,
  UrlResult,
  MapResult,
} from "./async/async.js";
