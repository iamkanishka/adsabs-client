/** ADS /oracle/* – paper recommendations and document matching. */
import { validationError } from "../errors/errors.js";
import type { HttpClient } from "../http/client.js";

export interface AlsoReadOptions {
  readonly rows?: number;
}
export interface MatchDocumentOptions {
  readonly title?: string;
  readonly abstract?: string;
  readonly authors?: string[];
  readonly year?: number;
  readonly docType?: string;
}

export class OracleService {
  constructor(private readonly http: HttpClient) {}

  alsoRead(bibcodes: string[], opts: AlsoReadOptions = {}): Promise<Record<string, unknown>> {
    if (bibcodes.length === 0) {
      return Promise.reject(validationError("AlsoRead requires at least one bibcode"));
    }
    const params: Record<string, string | number> = { bibcodes: bibcodes.join(",") };
    if (opts.rows !== undefined && opts.rows > 0) params["rows"] = opts.rows;
    return this.http.getJson("/oracle/alsoread", { params });
  }

  matchDocument(opts: MatchDocumentOptions): Promise<Record<string, unknown>> {
    const hasTitle = opts.title !== undefined && opts.title.length > 0;
    const hasAbstract = opts.abstract !== undefined && opts.abstract.length > 0;
    if (!hasTitle && !hasAbstract) {
      return Promise.reject(validationError("MatchDocument requires at least title or abstract"));
    }
    const body: Record<string, unknown> = {};
    if (opts.title !== undefined && opts.title.length > 0) body["title"] = opts.title;
    if (opts.abstract !== undefined && opts.abstract.length > 0) body["abstract"] = opts.abstract;
    if (opts.authors !== undefined && opts.authors.length > 0) body["author"] = opts.authors;
    if (opts.year !== undefined && opts.year > 0) body["year"] = opts.year;
    if (opts.docType !== undefined && opts.docType.length > 0) body["doctype"] = opts.docType;
    return this.http.postJson("/oracle/matchdoc", body);
  }
}
