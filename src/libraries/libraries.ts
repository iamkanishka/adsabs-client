/** ADS /biblib/* – private library CRUD, permissions, set operations. */
import { validationError } from "../errors/errors.js";
import type { HttpClient } from "../http/client.js";

export interface Library {
  id: string;
  name: string;
  description: string;
  numDocuments: number;
  dateCreated: string;
  dateLastModified: string;
  permission: string;
  public: boolean;
  owner: string;
  bibcodes?: string[];
}

export interface CreateLibraryOptions {
  readonly description?: string;
  readonly public?: boolean;
  readonly bibcodes?: string[];
}

export interface GetLibraryOptions {
  readonly rows?: number;
  readonly start?: number;
  readonly sort?: string;
}

export const LibraryOperation = {
  Union: "union",
  Intersection: "intersection",
  Difference: "difference",
  Copy: "copy",
  Empty: "empty",
} as const;
export type LibraryOperation = (typeof LibraryOperation)[keyof typeof LibraryOperation];

export interface SetOperationOptions {
  readonly libraries?: string[];
  readonly name?: string;
  readonly description?: string;
  readonly public?: boolean;
}

interface WireLibraryList {
  libraries?: WireLibrary[];
}
interface WireLibrary {
  id?: string;
  name?: string;
  description?: string;
  num_documents?: number;
  date_created?: string;
  date_last_modified?: string;
  permission?: string;
  public?: boolean;
  owner?: string;
  bibcodes?: string[];
}
interface WireLibraryDetail {
  metadata?: WireLibrary;
  documents?: string[];
}

export class LibrariesService {
  constructor(private readonly http: HttpClient) {}

  async list(): Promise<Library[]> {
    const raw = await this.http.getJson<WireLibraryList>("/biblib/libraries");
    return (raw.libraries ?? []).map(wireToLibrary);
  }

  async get(id: string, opts: GetLibraryOptions = {}): Promise<Library> {
    if (id.length === 0) throw validationError("library ID is required");
    const params: Record<string, string | number | boolean | undefined> = {};
    if (opts.rows !== undefined && opts.rows > 0) params["rows"] = opts.rows;
    if (opts.start !== undefined && opts.start > 0) params["start"] = opts.start;
    if (opts.sort !== undefined && opts.sort.length > 0) params["sort"] = opts.sort;
    const raw = await this.http.getJson<WireLibraryDetail>(`/biblib/libraries/${id}`, { params });
    const lib = wireToLibrary(raw.metadata ?? {});
    lib.id = id;
    lib.bibcodes = raw.documents ?? [];
    return lib;
  }

  async create(name: string, opts: CreateLibraryOptions = {}): Promise<Library> {
    if (name.length === 0) throw validationError("library name cannot be empty");
    const body: Record<string, unknown> = {
      name,
      description: opts.description ?? "",
      public: opts.public ?? false,
    };
    if (opts.bibcodes !== undefined && opts.bibcodes.length > 0) body["bibcode"] = opts.bibcodes;
    const raw = await this.http.postJson<WireLibrary>("/biblib/libraries", body);
    return wireToLibrary(raw);
  }

  async update(id: string, updates: Record<string, unknown>): Promise<void> {
    if (id.length === 0) throw validationError("library ID is required");
    await this.http.putJson(`/biblib/libraries/${id}`, updates);
  }

  async delete(id: string): Promise<void> {
    if (id.length === 0) throw validationError("library ID is required");
    await this.http.delete(`/biblib/libraries/${id}`);
  }

  async addDocuments(id: string, bibcodes: string[]): Promise<void> {
    return this.modifyDocs(id, "add", bibcodes);
  }

  async removeDocuments(id: string, bibcodes: string[]): Promise<void> {
    return this.modifyDocs(id, "remove", bibcodes);
  }

  async permissions(id: string): Promise<Record<string, unknown>[]> {
    return this.http.getJson(`/biblib/permissions/${id}`);
  }

  async setPermission(id: string, email: string, permission: string): Promise<void> {
    await this.http.postJson(`/biblib/permissions/${id}`, { email, permission });
  }

  async transfer(id: string, toEmail: string): Promise<void> {
    await this.http.postJson(`/biblib/transfer/${id}`, { email: toEmail });
  }

  async setOperation(
    id: string,
    op: LibraryOperation,
    opts: SetOperationOptions = {},
  ): Promise<void> {
    const body: Record<string, unknown> = { action: op, public: opts.public ?? false };
    if (opts.libraries !== undefined && opts.libraries.length > 0)
      body["libraries"] = opts.libraries;
    if (opts.name !== undefined && opts.name.length > 0) body["name"] = opts.name;
    if (opts.description !== undefined && opts.description.length > 0)
      body["description"] = opts.description;
    await this.http.postJson(`/biblib/operations/${id}`, body);
  }

  private async modifyDocs(id: string, action: string, bibcodes: string[]): Promise<void> {
    if (id.length === 0) return Promise.reject(validationError("library ID is required"));
    if (bibcodes.length === 0)
      return Promise.reject(validationError(`${action} requires at least one bibcode`));
    await this.http.postJson(`/biblib/documents/${id}`, { bibcode: bibcodes, action });
  }
}

function wireToLibrary(w: WireLibrary): Library {
  return {
    id: w.id ?? "",
    name: w.name ?? "",
    description: w.description ?? "",
    numDocuments: w.num_documents ?? 0,
    dateCreated: w.date_created ?? "",
    dateLastModified: w.date_last_modified ?? "",
    permission: w.permission ?? "",
    public: w.public ?? false,
    owner: w.owner ?? "",
    ...(w.bibcodes !== undefined ? { bibcodes: w.bibcodes } : {}),
  };
}
