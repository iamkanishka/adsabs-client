/** ADS /journals/* endpoints. */
import type { HttpClient } from "../http/client.js";

export interface JournalListOptions {
  readonly rows?: number;
  readonly start?: number;
}

export class JournalsService {
  constructor(private readonly http: HttpClient) {}

  summary(bibstem: string): Promise<Record<string, unknown>> {
    return this.http.getJson(`/journals/summary/${encodeURIComponent(bibstem)}`);
  }
  journal(bibstem: string): Promise<Record<string, unknown>> {
    return this.http.getJson(`/journals/journal/${encodeURIComponent(bibstem)}`);
  }
  volume(bibstem: string, vol: string): Promise<Record<string, unknown>> {
    return this.http.getJson(
      `/journals/volume/${encodeURIComponent(bibstem)}/${encodeURIComponent(vol)}`,
    );
  }
  byIssn(issn: string): Promise<Record<string, unknown>> {
    return this.http.getJson(`/journals/issn/${encodeURIComponent(issn)}`);
  }
  holdings(bibstem: string): Promise<Record<string, unknown>> {
    return this.http.getJson(`/journals/holdings/${encodeURIComponent(bibstem)}`);
  }
  list(opts: JournalListOptions = {}): Promise<Record<string, unknown>> {
    return this.http.getJson("/journals/", {
      params: { rows: opts.rows ?? 100, start: opts.start ?? 0 },
    });
  }
}
