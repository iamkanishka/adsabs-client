/**
 * Concurrent batch request helpers.
 * Default concurrency (3) is conservative — raise only with a high ADS quota.
 */
import type { ExportFormat, ExportService } from "../export/export.js";
import type { MetricsResponse, MetricsService } from "../metrics/metrics.js";
import type { ResolverService } from "../resolver/resolver.js";
import type { Doc, SearchResponse, SearchService } from "../search/search.js";

const DEFAULT_CONCURRENCY = 3;

export interface AsyncOptions {
  readonly maxConcurrency?: number;
  readonly signal?: AbortSignal;
}

export interface SearchResult {
  readonly query: string;
  readonly result: SearchResponse | null;
  readonly error: unknown;
}
export interface MetricsResult {
  readonly group: string[];
  readonly result: MetricsResponse | null;
  readonly error: unknown;
}
export interface UrlResult {
  readonly bibcode: string;
  readonly url: string;
  readonly error: unknown;
}
export interface MapResult<T, R> {
  readonly item: T;
  readonly result: R | null;
  readonly error: unknown;
}

interface ParallelResult<R> {
  readonly result: R | null;
  readonly error: unknown;
}

class Semaphore {
  private readonly queue: (() => void)[] = [];
  private running = 0;
  constructor(private readonly limit: number) {}
  async acquire(): Promise<void> {
    if (this.running < this.limit) {
      this.running++;
      return;
    }
    await new Promise<void>((resolve) => this.queue.push(resolve));
    this.running++;
  }
  release(): void {
    this.running--;
    const next = this.queue.shift();
    if (next !== undefined) next();
  }
}

async function parallel<T, R>(
  items: T[],
  fn: (item: T, signal?: AbortSignal) => Promise<R>,
  opts: AsyncOptions,
): Promise<ParallelResult<R>[]> {
  const limit =
    opts.maxConcurrency !== undefined && opts.maxConcurrency > 0
      ? opts.maxConcurrency
      : DEFAULT_CONCURRENCY;
  const sema = new Semaphore(limit);
  const out = new Array<ParallelResult<R>>(items.length);
  await Promise.all(
    items.map(async (item, i) => {
      await sema.acquire();
      try {
        out[i] = { result: await fn(item, opts.signal), error: null };
      } catch (err) {
        out[i] = { result: null, error: err };
      } finally {
        sema.release();
      }
    }),
  );
  return out;
}

export async function searchAll(
  svc: SearchService,
  queries: string[],
  opts: AsyncOptions = {},
): Promise<SearchResult[]> {
  const raw = await parallel(
    queries,
    (q, signal) => svc.query(q, signal !== undefined ? { signal } : {}),
    opts,
  );
  return raw.map((r, i) => ({ query: queries[i] ?? "", result: r.result, error: r.error }));
}

export async function fetchMetrics(
  svc: MetricsService,
  groups: string[][],
  opts: AsyncOptions = {},
): Promise<MetricsResult[]> {
  const raw = await parallel(groups, (g) => svc.fetch(g), opts);
  return raw.map((r, i) => ({ group: groups[i] ?? [], result: r.result, error: r.error }));
}

export async function exportAll(
  svc: ExportService,
  groups: string[][],
  format: ExportFormat,
  opts: AsyncOptions = {},
): Promise<string> {
  const raw = await parallel(groups, (g) => svc.export(format, g), opts);
  const errors = raw.filter((r) => r.error !== null);
  if (errors.length > 0) {
    throw new AggregateError(
      errors.map((r) => r.error),
      `exportAll: ${errors.length.toString()} group(s) failed`,
    );
  }
  return raw.map((r) => r.result ?? "").join("\n");
}

export async function resolveUrls(
  svc: ResolverService,
  bibcodes: string[],
  opts: AsyncOptions = {},
): Promise<UrlResult[]> {
  const raw = await parallel(bibcodes, (b) => svc.fullTextUrl(b), opts);
  return raw.map((r, i) => ({ bibcode: bibcodes[i] ?? "", url: r.result ?? "", error: r.error }));
}

export async function map<T, R>(
  items: T[],
  fn: (item: T, signal?: AbortSignal) => Promise<R>,
  opts: AsyncOptions = {},
): Promise<MapResult<T, R>[]> {
  const raw = await parallel(items, fn, opts);
  return raw.map((r, i) => ({ item: items[i] as T, result: r.result, error: r.error }));
}

export type { Doc };
