/**
 * Immutable, composable Solr query builder for the ADS Search API.
 * Every method returns a new `Query` instance — safe to share across pipelines.
 *
 * @example
 * ```ts
 * import { Query, SortDirection } from 'adsabs-client/query';
 * const q = new Query()
 *   .author('Hawking, S')
 *   .yearRange(1970, 2018)
 *   .sort('citation_count', SortDirection.Desc)
 *   .rows(20);
 * ```
 */

export const SortDirection = { Asc: "asc", Desc: "desc" } as const;
export type SortDirection = (typeof SortDirection)[keyof typeof SortDirection];

interface QueryState {
  readonly clauses: readonly string[];
  readonly fields: readonly string[];
  readonly sort: string;
  readonly rows: number;
  readonly start: number;
  readonly highlight: boolean;
  readonly highlightFields: readonly string[];
  readonly facets: readonly string[];
  readonly cursor: string;
}

const DEFAULT_STATE: QueryState = {
  clauses: [],
  fields: ["bibcode", "title", "author", "year", "abstract"],
  sort: "",
  rows: 10,
  start: 0,
  highlight: false,
  highlightFields: [],
  facets: [],
  cursor: "",
};

export class Query {
  private readonly state: QueryState;

  constructor(state: Partial<QueryState> = {}) {
    this.state = { ...DEFAULT_STATE, ...state };
  }

  // ─── Clause builders ───────────────────────────────────────────────────────
  fulltext(text: string): Query {
    return this.push(escapeSolr(text));
  }
  title(text: string): Query {
    return this.push(`title:${quoteSpaces(text)}`);
  }
  abstract(text: string): Query {
    return this.push(`abstract:${quoteSpaces(text)}`);
  }
  author(name: string): Query {
    return this.push(`author:"${name}"`);
  }
  firstAuthor(name: string): Query {
    return this.push(`author:"^${name}"`);
  }
  year(y: number): Query {
    return this.push(`year:${y.toString()}`);
  }
  yearRange(from: number, to: number): Query {
    return this.push(`year:[${from.toString()} TO ${to.toString()}]`);
  }
  property(p: string): Query {
    return this.push(`property:${p}`);
  }
  minCitations(n: number): Query {
    return this.push(`citation_count:[${n.toString()} TO *]`);
  }
  bibcode(code: string): Query {
    return this.push(`bibcode:${code}`);
  }
  doi(doi: string): Query {
    return this.push(`doi:${doi}`);
  }
  journal(bibstem: string): Query {
    return this.push(`bibstem:${bibstem}`);
  }
  keyword(kw: string): Query {
    return this.push(`keyword:${quoteSpaces(kw)}`);
  }
  raw(clause: string): Query {
    return this.push(clause);
  }

  // ─── Parameter setters ─────────────────────────────────────────────────────
  fields(...fs: string[]): Query {
    return this.with({ fields: fs });
  }
  sort(field: string, dir: SortDirection = SortDirection.Desc): Query {
    return this.with({ sort: `${field} ${dir}` });
  }
  rows(n: number): Query {
    return this.with({ rows: Math.min(n, 2000) });
  }
  start(offset: number): Query {
    return this.with({ start: offset });
  }
  highlight(...fs: string[]): Query {
    return this.with({
      highlight: true,
      highlightFields: fs.length > 0 ? fs : ["abstract", "body"],
    });
  }
  facet(field: string): Query {
    return this.with({ facets: [...this.state.facets, field] });
  }
  cursor(mark: string): Query {
    return this.with({ cursor: mark });
  }

  // ─── Serialisation ─────────────────────────────────────────────────────────
  toString(): string {
    if (this.state.clauses.length === 0) return "*:*";
    return this.state.clauses.join(" AND ");
  }

  toParams(): URLSearchParams {
    const sp = new URLSearchParams();
    sp.set("q", this.toString());
    sp.set("fl", this.state.fields.join(","));
    sp.set("rows", this.state.rows.toString());
    sp.set("start", this.state.start.toString());
    if (this.state.sort.length > 0) sp.set("sort", this.state.sort);
    if (this.state.highlight) {
      sp.set("hl", "true");
      sp.set("hl.fl", this.state.highlightFields.join(","));
    }
    if (this.state.facets.length > 0) {
      sp.set("facet", "true");
      for (const f of this.state.facets) sp.append("facet.field", f);
    }
    if (this.state.cursor.length > 0) sp.set("cursorMark", this.state.cursor);
    return sp;
  }

  get _rows(): number {
    return this.state.rows;
  }
  get _cursor(): string {
    return this.state.cursor;
  }
  get _fields(): readonly string[] {
    return this.state.fields;
  }

  private push(clause: string): Query {
    return this.with({ clauses: [...this.state.clauses, clause] });
  }
  private with(patch: Partial<QueryState>): Query {
    return new Query({ ...this.state, ...patch });
  }
}

const SOLR_SPECIALS = /[+\-&|!(){}[\]^~*?:\\/]/g;
export function escapeSolr(s: string): string {
  return s.replace(SOLR_SPECIALS, (c) => `\\${c}`);
}
export function quoteSpaces(s: string): string {
  return /[\s\t\n]/.test(s) ? `"${s}"` : s;
}
