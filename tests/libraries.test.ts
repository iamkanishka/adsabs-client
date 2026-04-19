import { describe, it, expect } from "vitest";
import { AdsClient, LibraryOperation } from "../src/index.js";
import { ErrorKind } from "../src/errors/errors.js";
import { makeFetch } from "./helpers.js";

const LIB_ID = "abc123def456";
const BIBCODE = "2016PhRvL.116f1102A";

function makeClient(responses: Parameters<typeof makeFetch>[0]) {
  const { fetch, calls } = makeFetch(responses);
  const client = new AdsClient({ apiToken: "test", fetch, maxAttempts: 1 });
  return { client, calls };
}

const LIB_WIRE = {
  id: LIB_ID,
  name: "My Papers",
  description: "Papers I like",
  num_documents: 5,
  date_created: "2024-01-01",
  date_last_modified: "2024-06-01",
  permission: "owner",
  public: false,
  owner: "user@example.com",
};

describe("LibrariesService.list", () => {
  it("GETs /biblib/libraries and returns Library[]", async () => {
    const { client, calls } = makeClient([{ status: 200, body: { libraries: [LIB_WIRE] } }]);
    const libs = await client.libraries.list();
    expect(calls[0]!.url).toContain("/biblib/libraries");
    expect(libs).toHaveLength(1);
    expect(libs[0]!.id).toBe(LIB_ID);
    expect(libs[0]!.name).toBe("My Papers");
    expect(libs[0]!.numDocuments).toBe(5);
    expect(libs[0]!.permission).toBe("owner");
  });

  it("returns empty array when no libraries", async () => {
    const { client } = makeClient([{ status: 200, body: { libraries: [] } }]);
    const libs = await client.libraries.list();
    expect(libs).toEqual([]);
  });
});

describe("LibrariesService.get", () => {
  it("GETs /biblib/libraries/:id with bibcodes", async () => {
    const { client, calls } = makeClient([
      {
        status: 200,
        body: {
          metadata: LIB_WIRE,
          documents: [BIBCODE, "2019ApJ...882L..24A"],
        },
      },
    ]);
    const lib = await client.libraries.get(LIB_ID);
    expect(calls[0]!.url).toContain(`/biblib/libraries/${LIB_ID}`);
    expect(lib.id).toBe(LIB_ID);
    expect(lib.bibcodes).toHaveLength(2);
    expect(lib.bibcodes![0]).toBe(BIBCODE);
  });

  it("throws validation for empty id", async () => {
    const { client } = makeClient([]);
    await expect(client.libraries.get("")).rejects.toMatchObject({
      kind: ErrorKind.Validation,
    });
  });
});

describe("LibrariesService.create", () => {
  it("POSTs to /biblib/libraries with name and options", async () => {
    const { client, calls } = makeClient([
      { status: 200, body: { id: "new_id", name: "My New Library" } },
    ]);
    const lib = await client.libraries.create("My New Library", {
      description: "test",
      public: true,
    });
    expect(calls[0]!.method).toBe("POST");
    expect(calls[0]!.url).toContain("/biblib/libraries");
    const body = calls[0]!.body as Record<string, unknown>;
    expect(body["name"]).toBe("My New Library");
    expect(body["description"]).toBe("test");
    expect(body["public"]).toBe(true);
    expect(lib.id).toBe("new_id");
  });

  it("includes initial bibcodes when provided", async () => {
    const { client, calls } = makeClient([
      { status: 200, body: { id: "lib1", name: "With Docs" } },
    ]);
    await client.libraries.create("With Docs", { bibcodes: [BIBCODE] });
    expect((calls[0]!.body as Record<string, unknown>)["bibcode"]).toEqual([BIBCODE]);
  });

  it("throws validation for empty name", async () => {
    const { client } = makeClient([]);
    await expect(client.libraries.create("")).rejects.toMatchObject({
      kind: ErrorKind.Validation,
    });
  });
});

describe("LibrariesService.update", () => {
  it("PUTs to /biblib/libraries/:id", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.libraries.update(LIB_ID, { name: "Renamed", public: true });
    expect(calls[0]!.method).toBe("PUT");
    expect(calls[0]!.url).toContain(`/biblib/libraries/${LIB_ID}`);
    expect((calls[0]!.body as Record<string, unknown>)["name"]).toBe("Renamed");
  });
});

describe("LibrariesService.delete", () => {
  it("DELETEs /biblib/libraries/:id", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.libraries.delete(LIB_ID);
    expect(calls[0]!.method).toBe("DELETE");
    expect(calls[0]!.url).toContain(`/biblib/libraries/${LIB_ID}`);
  });

  it("throws validation for empty id", async () => {
    const { client } = makeClient([]);
    await expect(client.libraries.delete("")).rejects.toMatchObject({
      kind: ErrorKind.Validation,
    });
  });
});

describe("LibrariesService.addDocuments / removeDocuments", () => {
  it("addDocuments POSTs action=add", async () => {
    const { client, calls } = makeClient([{ status: 200, body: { number_added: 1 } }]);
    await client.libraries.addDocuments(LIB_ID, [BIBCODE]);
    expect(calls[0]!.url).toContain(`/biblib/documents/${LIB_ID}`);
    const body = calls[0]!.body as Record<string, unknown>;
    expect(body["action"]).toBe("add");
    expect(body["bibcode"]).toEqual([BIBCODE]);
  });

  it("removeDocuments POSTs action=remove", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.libraries.removeDocuments(LIB_ID, [BIBCODE]);
    expect((calls[0]!.body as Record<string, unknown>)["action"]).toBe("remove");
  });

  it("addDocuments throws validation for empty bibcodes", async () => {
    const { client } = makeClient([]);
    await expect(client.libraries.addDocuments(LIB_ID, [])).rejects.toMatchObject({
      kind: ErrorKind.Validation,
    });
  });
});

describe("LibrariesService.setPermission / transfer / setOperation", () => {
  it("setPermission POSTs to permissions endpoint", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.libraries.setPermission(LIB_ID, "collab@example.com", "read");
    expect(calls[0]!.url).toContain(`/biblib/permissions/${LIB_ID}`);
    const body = calls[0]!.body as Record<string, unknown>;
    expect(body["email"]).toBe("collab@example.com");
    expect(body["permission"]).toBe("read");
  });

  it("transfer POSTs to transfer endpoint", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.libraries.transfer(LIB_ID, "new@example.com");
    expect(calls[0]!.url).toContain(`/biblib/transfer/${LIB_ID}`);
    expect((calls[0]!.body as Record<string, unknown>)["email"]).toBe("new@example.com");
  });

  it("setOperation POSTs union action", async () => {
    const { client, calls } = makeClient([{ status: 200, body: {} }]);
    await client.libraries.setOperation(LIB_ID, LibraryOperation.Union, {
      libraries: ["lib_b"],
      name: "Combined",
    });
    expect(calls[0]!.url).toContain(`/biblib/operations/${LIB_ID}`);
    const body = calls[0]!.body as Record<string, unknown>;
    expect(body["action"]).toBe("union");
    expect(body["libraries"]).toEqual(["lib_b"]);
    expect(body["name"]).toBe("Combined");
  });
});
