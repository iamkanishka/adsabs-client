/** ADS /objects/* – astronomical object name resolution. */
import { validationError } from "../errors/errors.js";
import type { HttpClient } from "../http/client.js";

function pathEncode(s: string): string {
  return encodeURIComponent(s).replace(
    /[*!()]/g,
    (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase(),
  );
}

export interface ObjectQueryOptions {
  readonly source?: string;
}

export class ObjectsService {
  constructor(private readonly http: HttpClient) {}

  resolve(name: string): Promise<Record<string, unknown>> {
    if (name.length === 0) return Promise.reject(validationError("object name is required"));
    return this.http.getJson(`/objects/${pathEncode(name)}`);
  }

  query(name: string, opts: ObjectQueryOptions = {}): Promise<Record<string, unknown>> {
    if (name.length === 0) return Promise.reject(validationError("object name is required"));
    const params: Record<string, string> = { query: name };
    if (opts.source !== undefined && opts.source.length > 0) params["source"] = opts.source;
    return this.http.getJson("/objects/query", { params });
  }

  resolveMany(names: string[], opts: ObjectQueryOptions = {}): Promise<Record<string, unknown>> {
    if (names.length === 0)
      return Promise.reject(validationError("at least one object name is required"));
    const body: Record<string, unknown> = { objects: names };
    if (opts.source !== undefined && opts.source.length > 0) body["source"] = opts.source;
    return this.http.postJson("/objects", body);
  }
}
