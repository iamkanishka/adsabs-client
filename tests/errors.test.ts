import { describe, it, expect } from "vitest";
import {
  AdsError,
  ErrorKind,
  validationError,
  networkError,
  decodeError,
  fromHttpStatus,
  parseRetryAfterHeader,
  extractErrorMessage,
} from "../src/errors/errors.js";

describe("AdsError", () => {
  it("has correct name and prototype chain", () => {
    const e = new AdsError({ kind: ErrorKind.NotFound, message: "nope" });
    expect(e).toBeInstanceOf(AdsError);
    expect(e).toBeInstanceOf(Error);
    expect(e.name).toBe("AdsError");
  });

  it("toString includes kind and message", () => {
    const e = new AdsError({ kind: ErrorKind.Server, message: "boom", statusCode: 500 });
    expect(e.toString()).toContain("server_error");
    expect(e.toString()).toContain("500");
    expect(e.toString()).toContain("boom");
  });

  it("toString without statusCode omits HTTP prefix", () => {
    const e = new AdsError({ kind: ErrorKind.Validation, message: "bad input" });
    expect(e.toString()).not.toContain("HTTP");
  });

  it("defaults statusCode to 0", () => {
    const e = new AdsError({ kind: ErrorKind.Network, message: "timeout" });
    expect(e.statusCode).toBe(0);
  });

  it("defaults retryAfterMs to 0", () => {
    const e = new AdsError({ kind: ErrorKind.RateLimited, message: "slow down" });
    expect(e.retryAfterMs).toBe(0);
  });
});

describe("validationError", () => {
  it("returns AdsError with Validation kind", () => {
    const e = validationError("name required");
    expect(e.kind).toBe(ErrorKind.Validation);
    expect(e.message).toBe("name required");
    expect(e.statusCode).toBe(0);
  });
});

describe("networkError", () => {
  it("wraps an Error instance", () => {
    const cause = new Error("ECONNREFUSED");
    const e = networkError(cause);
    expect(e.kind).toBe(ErrorKind.Network);
    expect(e.message).toContain("ECONNREFUSED");
    expect(e.cause).toBe(cause);
  });

  it("handles non-Error causes", () => {
    const e = networkError("string cause");
    expect(e.kind).toBe(ErrorKind.Network);
  });
});

describe("decodeError", () => {
  it("wraps a JSON parse error", () => {
    const cause = new SyntaxError("Unexpected token");
    const e = decodeError(cause);
    expect(e.kind).toBe(ErrorKind.Decode);
    expect(e.cause).toBe(cause);
  });
});

describe("fromHttpStatus", () => {
  it("maps 401 → Unauthorized", () => {
    const e = fromHttpStatus(401, "Unauthorized", 0);
    expect(e.kind).toBe(ErrorKind.Unauthorized);
    expect(e.statusCode).toBe(401);
  });

  it("maps 403 → Forbidden", () => {
    const e = fromHttpStatus(403, "", 0);
    expect(e.kind).toBe(ErrorKind.Forbidden);
    expect(e.message).toContain("forbidden");
  });

  it("maps 404 → NotFound", () => {
    const e = fromHttpStatus(404, "Record not found", 0);
    expect(e.kind).toBe(ErrorKind.NotFound);
    expect(e.message).toBe("Record not found");
  });

  it("maps 429 → RateLimited with retryAfterMs", () => {
    const e = fromHttpStatus(429, "", 30_000);
    expect(e.kind).toBe(ErrorKind.RateLimited);
    expect(e.retryAfterMs).toBe(30_000);
    expect(e.message).toContain("30s");
  });

  it("maps 500 → Server", () => {
    const e = fromHttpStatus(500, "Internal error", 0);
    expect(e.kind).toBe(ErrorKind.Server);
    expect(e.statusCode).toBe(500);
  });

  it("maps 503 → Server", () => {
    const e = fromHttpStatus(503, "", 0);
    expect(e.kind).toBe(ErrorKind.Server);
  });

  it("maps unknown 4xx → Unknown", () => {
    const e = fromHttpStatus(418, "I'm a teapot", 0);
    expect(e.kind).toBe(ErrorKind.Unknown);
  });

  it("falls back to default message when body is empty", () => {
    const e = fromHttpStatus(401, "", 0);
    expect(e.message).toContain("unauthorized");
  });
});

describe("parseRetryAfterHeader", () => {
  it("parses numeric seconds", () => {
    const h = new Headers({ "retry-after": "60" });
    expect(parseRetryAfterHeader(h)).toBe(60_000);
  });

  it("parses decimal seconds", () => {
    const h = new Headers({ "retry-after": "1.5" });
    expect(parseRetryAfterHeader(h)).toBe(1500);
  });

  it("defaults to 60s when header is absent", () => {
    const h = new Headers();
    expect(parseRetryAfterHeader(h)).toBe(60_000);
  });

  it("defaults to 60s when value is non-numeric", () => {
    const h = new Headers({ "retry-after": "soon" });
    expect(parseRetryAfterHeader(h)).toBe(60_000);
  });
});

describe("extractErrorMessage", () => {
  it("extracts 'error' field from JSON", () => {
    expect(extractErrorMessage('{"error":"bad token"}')).toBe("bad token");
  });

  it("extracts 'message' field from JSON", () => {
    expect(extractErrorMessage('{"message":"rate limited"}')).toBe("rate limited");
  });

  it("prefers 'error' over 'message'", () => {
    expect(extractErrorMessage('{"error":"err","message":"msg"}')).toBe("err");
  });

  it("returns truncated raw text for non-JSON", () => {
    const result = extractErrorMessage("plain text error");
    expect(result).toBe("plain text error");
  });

  it("truncates long bodies to 300 chars", () => {
    const long = "x".repeat(400);
    expect(extractErrorMessage(long).length).toBe(300);
  });
});
