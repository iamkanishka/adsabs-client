/** ADS /resolver/:bibcode – resolve bibcodes to resource links. */
import { validationError } from "../errors/errors.js";
import type { HttpClient } from "../http/client.js";

export const LinkType = {
  Abstract: "abstract",
  Citations: "citations",
  References: "references",
  Full: "full",
  Preprint: "preprint",
  Data: "data",
  Graphics: "graphics",
  ESource: "esource",
  Associated: "associated",
  Metrics: "metrics",
  Similar: "similar",
} as const;
export type LinkType = (typeof LinkType)[keyof typeof LinkType];

const VALID_LINK_TYPES = new Set<string>(Object.values(LinkType));

export class ResolverService {
  constructor(private readonly http: HttpClient) {}

  resolve(bibcode: string): Promise<Record<string, unknown>> {
    if (bibcode.length === 0) return Promise.reject(validationError("bibcode is required"));
    return this.http.getJson(`/resolver/${encodeURIComponent(bibcode)}`);
  }

  resolveType(bibcode: string, linkType: LinkType): Promise<Record<string, unknown>> {
    if (bibcode.length === 0) return Promise.reject(validationError("bibcode is required"));
    if (!VALID_LINK_TYPES.has(linkType)) {
      return Promise.reject(
        validationError(
          `invalid link type "${linkType}"; valid: ${[...VALID_LINK_TYPES].join(", ")}`,
        ),
      );
    }
    return this.http.getJson(`/resolver/${encodeURIComponent(bibcode)}/${linkType}`);
  }

  async fullTextUrl(bibcode: string): Promise<string> {
    const res = await this.resolveType(bibcode, LinkType.Full);
    return extractUrl(res, bibcode, "full-text");
  }

  async preprintUrl(bibcode: string): Promise<string> {
    const res = await this.resolveType(bibcode, LinkType.Preprint);
    return extractUrl(res, bibcode, "preprint");
  }
}

function extractUrl(m: Record<string, unknown>, bibcode: string, kind: string): string {
  const resolved = m["resolved"];
  if (typeof resolved !== "object" || resolved === null) {
    throw validationError(`no ${kind} URL for ${bibcode}`);
  }
  const url = (resolved as Record<string, unknown>)["url"];
  if (typeof url !== "string" || url.length === 0) {
    throw validationError(`no ${kind} URL for ${bibcode}`);
  }
  return url;
}
