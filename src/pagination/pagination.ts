/**
 * Cursor- and offset-based pagination helpers built on top of SearchService.
 */
import type { Doc, SearchResponse, SearchService } from "../search/search.js";

const MAX_OFFSET_ROWS = 10_000;

export interface CollectOptions {
  readonly rows?: number;
  readonly maxResults?: number;
  readonly signal?: AbortSignal;
}
export interface PageOptions {
  readonly rows?: number;
  readonly maxResults?: number;
  readonly signal?: AbortSignal;
}

export class PaginationService {
  constructor(private readonly search: SearchService) {}

  async count(q: string, opts?: { signal?: AbortSignal }): Promise<number> {
    const resp = await this.search.query(q, {
      rows: 0,
      fields: ["id"],
      ...(opts?.signal !== undefined ? { signal: opts.signal } : {}),
    });
    return resp.numFound;
  }

  static needsCursor(numFound: number): boolean {
    return numFound > MAX_OFFSET_ROWS;
  }

  async collectAll(q: string, opts: CollectOptions = {}): Promise<Doc[]> {
    const rowsIn = opts.rows ?? 0;
    const rows = rowsIn > 0 ? rowsIn : 200;
    const max = opts.maxResults ?? 0;
    const all: Doc[] = [];
    const iter = this.search.stream(q, {
      rows,
      ...(opts.signal !== undefined ? { signal: opts.signal } : {}),
    });
    for await (const doc of iter) {
      all.push(doc);
      if (max > 0 && all.length >= max) break;
    }
    return all;
  }

  pages(q: string, opts: PageOptions = {}): AsyncIterable<SearchResponse> {
    return pageIterable(this.search, q, opts);
  }
}

async function* pageIterable(
  svc: SearchService,
  q: string,
  opts: PageOptions,
): AsyncIterable<SearchResponse> {
  const rowsIn = opts.rows ?? 0;
  const rows = rowsIn > 0 ? rowsIn : 200;
  const max = opts.maxResults ?? 0;
  let cursor = "*";
  let total = 0;

  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  while (true) {
    const resp = await svc.query(q, {
      rows,
      extra: { cursorMark: cursor },
      ...(opts.signal !== undefined ? { signal: opts.signal } : {}),
    });

    if (resp.docs.length === 0) return;

    if (max > 0) {
      const remaining = max - total;
      if (remaining <= 0) return;
      if (resp.docs.length > remaining) {
        resp.docs = resp.docs.slice(0, remaining);
      }
    }

    yield resp;
    total += resp.docs.length;
    if (max > 0 && total >= max) return;
    if (resp.nextCursorMark.length === 0 || resp.nextCursorMark === cursor) return;
    cursor = resp.nextCursorMark;
  }
}
