/** ADS /metrics endpoint. */
import { validationError } from "../errors/errors.js";
import type { HttpClient } from "../http/client.js";

export const MetricType = {
  All: "",
  Basic: "basic",
  Citations: "citations",
  Indicators: "indicators",
  Histograms: "histograms",
  TimeSeries: "timeseries",
} as const;
export type MetricType = (typeof MetricType)[keyof typeof MetricType];

export interface MetricsResponse {
  readonly basicStats: Record<string, unknown>;
  readonly citationStats: Record<string, unknown>;
  readonly histograms: Record<string, unknown>;
  readonly indicators: Record<string, unknown>;
  readonly timeSeries: Record<string, unknown>;
  readonly skippedBibcodes: string[];
}

interface WireMetrics {
  "basic stats"?: Record<string, unknown>;
  "citation stats"?: Record<string, unknown>;
  histograms?: Record<string, unknown>;
  indicators?: Record<string, unknown>;
  "time series"?: Record<string, unknown>;
  "skipped bibcodes"?: string[];
}

export class MetricsService {
  constructor(private readonly http: HttpClient) {}

  fetch(bibcodes: string[]): Promise<MetricsResponse> {
    return this.request(bibcodes, MetricType.All);
  }
  basic(bibcodes: string[]): Promise<MetricsResponse> {
    return this.request(bibcodes, MetricType.Basic);
  }
  citations(bibcodes: string[]): Promise<MetricsResponse> {
    return this.request(bibcodes, MetricType.Citations);
  }
  indicators(bibcodes: string[]): Promise<MetricsResponse> {
    return this.request(bibcodes, MetricType.Indicators);
  }
  histograms(bibcodes: string[]): Promise<MetricsResponse> {
    return this.request(bibcodes, MetricType.Histograms);
  }
  timeSeries(bibcodes: string[]): Promise<MetricsResponse> {
    return this.request(bibcodes, MetricType.TimeSeries);
  }

  private async request(bibcodes: string[], type: MetricType): Promise<MetricsResponse> {
    if (bibcodes.length === 0) throw validationError("metrics requires at least one bibcode");
    const body: Record<string, unknown> = { bibcodes };
    if (type.length > 0) body["types"] = [type];
    const raw = await this.http.postJson<WireMetrics>("/metrics", body);
    return {
      basicStats: raw["basic stats"] ?? {},
      citationStats: raw["citation stats"] ?? {},
      histograms: raw.histograms ?? {},
      indicators: raw.indicators ?? {},
      timeSeries: raw["time series"] ?? {},
      skippedBibcodes: raw["skipped bibcodes"] ?? [],
    };
  }
}

export function hIndex(r: MetricsResponse): number {
  return numVal(r.indicators, "h");
}
export function gIndex(r: MetricsResponse): number {
  return numVal(r.indicators, "g");
}
export function totalCitations(r: MetricsResponse): number {
  return numVal(r.basicStats, "total citations");
}

function numVal(m: Record<string, unknown>, key: string): number {
  const v = m[key];
  return typeof v === "number" ? v : 0;
}
