import { describe, it, expect } from "vitest";
import { AdsClient, ExportFormat } from "../src/index.js";
import { ErrorKind } from "../src/errors/errors.js";
import { makeFetch } from "./helpers.js";

const BIBCODES = ["2016PhRvL.116f1102A", "2019ApJ...882L..24A"];

function makeClient(responses: Parameters<typeof makeFetch>[0]) {
  const { fetch, calls } = makeFetch(responses);
  const client = new AdsClient({ apiToken: "test", fetch, maxAttempts: 1 });
  return { client, calls };
}

describe("ExportService", () => {
  it.each([
    ExportFormat.BibTeX,
    ExportFormat.RIS,
    ExportFormat.EndNote,
    ExportFormat.AASTeX,
    ExportFormat.MNRAS,
    ExportFormat.Icarus,
    ExportFormat.SoPh,
    ExportFormat.RefAbsXML,
    ExportFormat.RSS,
  ] as const)("export('%s') POSTs to correct endpoint", async (format) => {
    const { client, calls } = makeClient([{ status: 200, body: { export: `content_${format}` } }]);
    const result = await client.export.export(format, BIBCODES);
    expect(calls[0]!.method).toBe("POST");
    expect(calls[0]!.url).toContain(`/export/${format}`);
    expect(result).toBe(`content_${format}`);
  });

  it("bibtex() convenience wrapper works", async () => {
    const { client, calls } = makeClient([{ status: 200, body: { export: "@article{...}" } }]);
    const r = await client.export.bibtex(BIBCODES);
    expect(calls[0]!.url).toContain("/export/bibtex");
    expect(r).toBe("@article{...}");
  });

  it("sends bibcodes array in request body", async () => {
    const { client, calls } = makeClient([{ status: 200, body: { export: "text" } }]);
    await client.export.bibtex(BIBCODES);
    expect((calls[0]!.body as Record<string, unknown>)["bibcode"]).toEqual(BIBCODES);
  });

  it("sends journalformat when provided", async () => {
    const { client, calls } = makeClient([{ status: 200, body: { export: "text" } }]);
    await client.export.bibtex(BIBCODES, { journalFormat: "2" });
    expect((calls[0]!.body as Record<string, unknown>)["journalformat"]).toBe("2");
  });

  it("accepts 'msg' field as fallback", async () => {
    const { client } = makeClient([{ status: 200, body: { msg: "result_via_msg" } }]);
    const r = await client.export.ris(BIBCODES);
    expect(r).toBe("result_via_msg");
  });

  it("throws validation error for empty bibcodes", async () => {
    const { client } = makeClient([]);
    await expect(client.export.bibtex([])).rejects.toMatchObject({
      kind: ErrorKind.Validation,
    });
  });

  it("custom() POSTs to /export/custom with format template", async () => {
    const { client, calls } = makeClient([{ status: 200, body: { export: "custom_result" } }]);
    const r = await client.export.custom(BIBCODES, "%T\\n%A\\n%Y\\n");
    expect(calls[0]!.url).toContain("/export/custom");
    expect((calls[0]!.body as Record<string, unknown>)["format"]).toBe("%T\\n%A\\n%Y\\n");
    expect(r).toBe("custom_result");
  });

  it("custom() throws validation for empty template", async () => {
    const { client } = makeClient([]);
    await expect(client.export.custom(BIBCODES, "")).rejects.toMatchObject({
      kind: ErrorKind.Validation,
    });
  });

  it("custom() throws validation for empty bibcodes", async () => {
    const { client } = makeClient([]);
    await expect(client.export.custom([], "%T")).rejects.toMatchObject({
      kind: ErrorKind.Validation,
    });
  });
});
