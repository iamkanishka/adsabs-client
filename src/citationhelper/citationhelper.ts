/** ADS /citation_helper – suggest missing references. */
import { validationError } from "../errors/errors.js";
import type { HttpClient } from "../http/client.js";

export interface CitationHelperOptions {
  readonly references: string[];
  readonly title?: string;
  readonly abstract?: string;
}

export class CitationHelperService {
  constructor(private readonly http: HttpClient) {}

  suggest(opts: CitationHelperOptions): Promise<Record<string, unknown>> {
    if (opts.references.length === 0) {
      return Promise.reject(validationError("Suggest requires at least one reference bibcode"));
    }
    const body: Record<string, unknown> = { bibcodes: opts.references };
    if (opts.title !== undefined && opts.title.length > 0) body["title"] = opts.title;
    if (opts.abstract !== undefined && opts.abstract.length > 0) body["abstract"] = opts.abstract;
    return this.http.postJson("/citation_helper", body);
  }
}
