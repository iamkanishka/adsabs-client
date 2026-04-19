/** ADS /vis/* – author network, paper network, word cloud. */
import { validationError } from "../errors/errors.js";
import type { HttpClient } from "../http/client.js";

export interface AuthorNetworkOptions {
  readonly maxAuthors?: number;
}
export interface WordCloudOptions {
  readonly numWords?: number;
}

export class VisService {
  constructor(private readonly http: HttpClient) {}

  authorNetwork(
    bibcodes: string[],
    opts: AuthorNetworkOptions = {},
  ): Promise<Record<string, unknown>> {
    if (bibcodes.length === 0)
      return Promise.reject(validationError("AuthorNetwork requires at least one bibcode"));
    return this.http.postJson(
      "/vis/author-network",
      buildVisBody(bibcodes, opts.maxAuthors, undefined),
    );
  }

  paperNetwork(bibcodes: string[]): Promise<Record<string, unknown>> {
    if (bibcodes.length === 0)
      return Promise.reject(validationError("PaperNetwork requires at least one bibcode"));
    return this.http.postJson("/vis/paper-network", buildVisBody(bibcodes, undefined, undefined));
  }

  wordCloud(bibcodes: string[], opts: WordCloudOptions = {}): Promise<Record<string, unknown>> {
    if (bibcodes.length === 0)
      return Promise.reject(validationError("WordCloud requires at least one bibcode"));
    return this.http.postJson("/vis/word-cloud", buildVisBody(bibcodes, undefined, opts.numWords));
  }
}

function buildVisBody(
  bibcodes: string[],
  maxAuthor: number | undefined,
  numWords: number | undefined,
): Record<string, unknown> {
  const body: Record<string, unknown> = { bibcodes };
  if (maxAuthor !== undefined && maxAuthor > 0) body["maxauthor"] = maxAuthor;
  if (numWords !== undefined && numWords > 0) body["numwords"] = numWords;
  return body;
}
