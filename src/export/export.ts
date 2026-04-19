/** ADS /export/:format endpoint. */
import { decodeError, validationError } from "../errors/errors.js";
import type { HttpClient } from "../http/client.js";

export const ExportFormat = {
  BibTeX: "bibtex",
  EndNote: "endnote",
  RIS: "ris",
  AASTeX: "aastex",
  MNRAS: "mnras",
  Icarus: "icarus",
  SoPh: "soph",
  RefAbsXML: "refabsxml",
  RSS: "rss",
} as const;
export type ExportFormat = (typeof ExportFormat)[keyof typeof ExportFormat];

export interface ExportOptions {
  readonly journalFormat?: string;
  readonly signal?: AbortSignal;
}

export class ExportService {
  constructor(private readonly http: HttpClient) {}

  async export(
    format: ExportFormat,
    bibcodes: string[],
    opts: ExportOptions = {},
  ): Promise<string> {
    if (bibcodes.length === 0) throw validationError("export requires at least one bibcode");
    const body: Record<string, unknown> = { bibcode: bibcodes };
    if (opts.journalFormat !== undefined && opts.journalFormat.length > 0)
      body["journalformat"] = opts.journalFormat;
    const raw = await this.http.postJson<unknown>(
      `/export/${format}`,
      body,
      opts.signal !== undefined ? { signal: opts.signal } : {},
    );
    return extractExportText(raw);
  }

  async custom(bibcodes: string[], template: string, opts: ExportOptions = {}): Promise<string> {
    if (bibcodes.length === 0) throw validationError("export requires at least one bibcode");
    if (template.length === 0) throw validationError("Custom: format template cannot be empty");
    const body: Record<string, unknown> = { bibcode: bibcodes, format: template };
    if (opts.journalFormat !== undefined && opts.journalFormat.length > 0)
      body["journalformat"] = opts.journalFormat;
    const raw = await this.http.postJson<unknown>(
      "/export/custom",
      body,
      opts.signal !== undefined ? { signal: opts.signal } : {},
    );
    return extractExportText(raw);
  }

  bibtex(b: string[], o?: ExportOptions): Promise<string> {
    return this.export(ExportFormat.BibTeX, b, o);
  }
  endnote(b: string[], o?: ExportOptions): Promise<string> {
    return this.export(ExportFormat.EndNote, b, o);
  }
  ris(b: string[], o?: ExportOptions): Promise<string> {
    return this.export(ExportFormat.RIS, b, o);
  }
  aastex(b: string[], o?: ExportOptions): Promise<string> {
    return this.export(ExportFormat.AASTeX, b, o);
  }
  mnras(b: string[], o?: ExportOptions): Promise<string> {
    return this.export(ExportFormat.MNRAS, b, o);
  }
  icarus(b: string[], o?: ExportOptions): Promise<string> {
    return this.export(ExportFormat.Icarus, b, o);
  }
  soph(b: string[], o?: ExportOptions): Promise<string> {
    return this.export(ExportFormat.SoPh, b, o);
  }
  refabsxml(b: string[], o?: ExportOptions): Promise<string> {
    return this.export(ExportFormat.RefAbsXML, b, o);
  }
  rss(b: string[], o?: ExportOptions): Promise<string> {
    return this.export(ExportFormat.RSS, b, o);
  }
}

function extractExportText(raw: unknown): string {
  if (typeof raw === "object" && raw !== null) {
    const obj = raw as Record<string, unknown>;
    if (typeof obj["export"] === "string") return obj["export"];
    if (typeof obj["msg"] === "string") return obj["msg"];
  }
  throw decodeError(new Error("unexpected export response format"));
}
