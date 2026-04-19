/**
 * Shared test utilities.
 *
 * `makeFetch` builds a minimal mock `fetch` that returns controlled responses,
 * letting tests run with zero network I/O.
 */

export interface MockResponse {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
}

export interface FetchCall {
  method: string;
  url: string;
  body: unknown;
  headers: Record<string, string>;
}

/**
 * Build a mock fetch that returns the provided responses in sequence.
 * The last response is repeated if more requests are made than responses provided.
 */
export function makeFetch(responses: MockResponse[]): {
  fetch: typeof globalThis.fetch;
  calls: FetchCall[];
} {
  const calls: FetchCall[] = [];
  let idx = 0;

  const fetchMock = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === "string" ? input : input.toString();
    const method = init?.method ?? "GET";

    let parsedBody: unknown = undefined;
    if (init?.body) {
      try {
        parsedBody = typeof init.body === "string" ? JSON.parse(init.body) : init.body;
      } catch {
        parsedBody = init.body;
      }
    }

    const headers: Record<string, string> = {};
    if (init?.headers) {
      const h = new Headers(init.headers as HeadersInit);
      h.forEach((v, k) => {
        headers[k] = v;
      });
    }

    calls.push({ method, url, body: parsedBody, headers });

    const spec = responses[Math.min(idx, responses.length - 1)]!;
    idx++;

    const status = spec.status ?? 200;
    const bodyText = spec.body !== undefined ? JSON.stringify(spec.body) : "";

    const respHeaders = new Headers({
      "content-type": "application/json",
      ...spec.headers,
    });

    return new Response(bodyText, { status, headers: respHeaders });
  };

  return { fetch: fetchMock as typeof globalThis.fetch, calls };
}

export const RATE_LIMIT_HEADERS = {
  "x-ratelimit-limit": "5000",
  "x-ratelimit-remaining": "4980",
  "x-ratelimit-reset": "1735689600",
};

export function searchBody(numFound = 3, docs: unknown[] = [], nextCursorMark = "") {
  return {
    responseHeader: { QTime: 5, status: 0 },
    response: { numFound, start: 0, docs },
    ...(nextCursorMark ? { nextCursorMark } : {}),
  };
}

export function makeClient(responses: MockResponse[]) {
  const { fetch, calls } = makeFetch(responses);
  // Inline import to avoid circular issues in tests.
  // We import AdsClient lazily here.
  return { fetch, calls };
}
