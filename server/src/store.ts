import { readFile, writeFile, rename, unlink, mkdir, readdir, access } from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import { join, basename, extname } from "node:path";
import chokidar, { type FSWatcher } from "chokidar";
import { parseNote, serializeNote, metaOf } from "./frontmatter.js";
import type { Edge, Note, NoteMeta, Tag } from "./types.js";

export class StoreError extends Error {
  statusCode: number;
  details: unknown;
  constructor(statusCode: number, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

const NOTE_ID_RX = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

function assertNoteId(id: string): void {
  if (!NOTE_ID_RX.test(id)) {
    throw new StoreError(
      400,
      `Invalid note id "${id}". Use letters, digits, _ or - (max 64 chars).`,
    );
  }
}

function assertTagId(id: string): void {
  if (!NOTE_ID_RX.test(id)) {
    throw new StoreError(
      400,
      `Invalid tag id "${id}". Use letters, digits, _ or - (max 64 chars).`,
    );
  }
}

async function atomicWrite(path: string, content: string): Promise<void> {
  const tmp = `${path}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, content, "utf8");
  await rename(tmp, path);
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path, fsConstants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export interface StoreOpts {
  dataDir: string;
}

export class Store {
  readonly dataDir: string;
  readonly notesDir: string;
  readonly tagsPath: string;
  readonly graphPath: string;

  private notes = new Map<string, Note>();
  private edges: Edge[] = [];
  private tags: Tag[] = [];
  private watcher?: FSWatcher;
  private listeners = new Set<() => void>();

  constructor(opts: StoreOpts) {
    this.dataDir = opts.dataDir;
    this.notesDir = join(this.dataDir, "notes");
    this.tagsPath = join(this.dataDir, "tags.json");
    this.graphPath = join(this.dataDir, "graph.json");
  }

  async init(): Promise<void> {
    await mkdir(this.notesDir, { recursive: true });
    if (!(await exists(this.tagsPath))) {
      await atomicWrite(this.tagsPath, JSON.stringify({ tags: [] }, null, 2) + "\n");
    }
    if (!(await exists(this.graphPath))) {
      await atomicWrite(this.graphPath, JSON.stringify({ edges: [] }, null, 2) + "\n");
    }
    await this.reloadTags();
    await this.reloadEdges();
    await this.reloadAllNotes();
    this.startWatcher();
  }

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) {
      try {
        fn();
      } catch (err) {
        console.error("listener error", err);
      }
    }
  }

  private startWatcher(): void {
    this.watcher = chokidar.watch([this.notesDir, this.tagsPath, this.graphPath], {
      ignoreInitial: true,
      awaitWriteFinish: { stabilityThreshold: 100, pollInterval: 50 },
    });
    this.watcher.on("all", (event, path) => {
      void (async () => {
        try {
          if (path === this.tagsPath) {
            await this.reloadTags();
          } else if (path === this.graphPath) {
            await this.reloadEdges();
          } else if (path.startsWith(this.notesDir) && extname(path) === ".md") {
            const id = basename(path, ".md");
            if (event === "unlink") {
              this.notes.delete(id);
            } else {
              await this.reloadNote(id);
            }
          }
          this.emit();
        } catch (err) {
          console.error("watcher reload failed", err);
        }
      })();
    });
  }

  async close(): Promise<void> {
    await this.watcher?.close();
  }

  // ---------- tags ----------

  private async reloadTags(): Promise<void> {
    const raw = await readFile(this.tagsPath, "utf8");
    const data = JSON.parse(raw) as { tags?: Tag[] };
    this.tags = Array.isArray(data.tags) ? data.tags : [];
  }

  private async persistTags(): Promise<void> {
    await atomicWrite(this.tagsPath, JSON.stringify({ tags: this.tags }, null, 2) + "\n");
  }

  listTags(): Tag[] {
    return [...this.tags];
  }

  getTag(id: string): Tag | undefined {
    return this.tags.find((t) => t.id === id);
  }

  async createTag(input: { id: string; label?: string; color?: string }): Promise<Tag> {
    assertTagId(input.id);
    if (this.getTag(input.id)) {
      throw new StoreError(409, `Tag "${input.id}" already exists.`);
    }
    const tag: Tag = {
      id: input.id,
      label: input.label ?? input.id,
      color: input.color ?? "#888888",
    };
    this.tags.push(tag);
    await this.persistTags();
    this.emit();
    return tag;
  }

  async updateTag(id: string, patch: Partial<Pick<Tag, "label" | "color">>): Promise<Tag> {
    const tag = this.getTag(id);
    if (!tag) throw new StoreError(404, `Tag "${id}" not found.`);
    if (patch.label !== undefined) tag.label = patch.label;
    if (patch.color !== undefined) tag.color = patch.color;
    await this.persistTags();
    this.emit();
    return tag;
  }

  async deleteTag(id: string): Promise<void> {
    const tag = this.getTag(id);
    if (!tag) throw new StoreError(404, `Tag "${id}" not found.`);
    const noteRefs: string[] = [];
    for (const note of this.notes.values()) {
      if (note.tags.includes(id)) noteRefs.push(note.id);
    }
    const edgeRefs = this.edges.filter((e) => e.tag === id).map((e) => e.id);
    if (noteRefs.length > 0 || edgeRefs.length > 0) {
      throw new StoreError(409, `Tag "${id}" is in use; cannot delete.`, {
        notes: noteRefs,
        edges: edgeRefs,
      });
    }
    this.tags = this.tags.filter((t) => t.id !== id);
    await this.persistTags();
    this.emit();
  }

  // ---------- notes ----------

  private notePath(id: string): string {
    return join(this.notesDir, `${id}.md`);
  }

  private async reloadAllNotes(): Promise<void> {
    this.notes.clear();
    const entries = await readdir(this.notesDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      if (extname(entry.name) !== ".md") continue;
      const id = basename(entry.name, ".md");
      await this.reloadNote(id);
    }
  }

  private async reloadNote(id: string): Promise<void> {
    try {
      const raw = await readFile(this.notePath(id), "utf8");
      const note = parseNote(id, raw);
      this.notes.set(id, note);
    } catch {
      this.notes.delete(id);
    }
  }

  listNotes(): NoteMeta[] {
    return [...this.notes.values()].map(metaOf).sort((a, b) => a.id.localeCompare(b.id));
  }

  getNote(id: string): Note {
    const note = this.notes.get(id);
    if (!note) throw new StoreError(404, `Note "${id}" not found.`);
    return note;
  }

  private validateTagRefs(tags: string[]): void {
    const missing = tags.filter((t) => !this.getTag(t));
    if (missing.length > 0) {
      throw new StoreError(400, `Unknown tag(s): ${missing.join(", ")}.`, { missing });
    }
  }

  async createNote(input: {
    id: string;
    title?: string;
    tags?: string[];
    body?: string;
  }): Promise<Note> {
    assertNoteId(input.id);
    if (this.notes.has(input.id)) {
      throw new StoreError(409, `Note "${input.id}" already exists.`);
    }
    const tags = input.tags ?? [];
    this.validateTagRefs(tags);
    const note: Note = {
      id: input.id,
      title: input.title ?? input.id,
      tags,
      body: input.body ?? "",
    };
    await atomicWrite(this.notePath(input.id), serializeNote(note));
    this.notes.set(note.id, note);
    this.emit();
    return note;
  }

  async updateNote(
    id: string,
    patch: Partial<Pick<Note, "title" | "tags" | "body">>,
  ): Promise<Note> {
    const current = this.getNote(id);
    const next: Note = {
      ...current,
      ...patch,
      tags: patch.tags ?? current.tags,
    };
    this.validateTagRefs(next.tags);
    await atomicWrite(this.notePath(id), serializeNote(next));
    this.notes.set(id, next);
    this.emit();
    return next;
  }

  async renameNote(oldId: string, newId: string): Promise<Note> {
    assertNoteId(newId);
    if (oldId === newId) return this.getNote(oldId);
    const note = this.getNote(oldId);
    if (this.notes.has(newId)) {
      throw new StoreError(409, `Note "${newId}" already exists.`);
    }
    const moved: Note = { ...note, id: newId, title: note.title === oldId ? newId : note.title };
    await atomicWrite(this.notePath(newId), serializeNote(moved));
    await unlink(this.notePath(oldId));
    this.notes.delete(oldId);
    this.notes.set(newId, moved);
    let edgesChanged = false;
    for (const edge of this.edges) {
      if (edge.source === oldId) {
        edge.source = newId;
        edgesChanged = true;
      }
      if (edge.target === oldId) {
        edge.target = newId;
        edgesChanged = true;
      }
    }
    if (edgesChanged) await this.persistEdges();
    this.emit();
    return moved;
  }

  async deleteNote(id: string): Promise<void> {
    if (!this.notes.has(id)) throw new StoreError(404, `Note "${id}" not found.`);
    await unlink(this.notePath(id));
    this.notes.delete(id);
    const before = this.edges.length;
    this.edges = this.edges.filter((e) => e.source !== id && e.target !== id);
    if (this.edges.length !== before) await this.persistEdges();
    this.emit();
  }

  // ---------- edges ----------

  private async reloadEdges(): Promise<void> {
    const raw = await readFile(this.graphPath, "utf8");
    const data = JSON.parse(raw) as { edges?: Edge[] };
    this.edges = Array.isArray(data.edges) ? data.edges : [];
  }

  private async persistEdges(): Promise<void> {
    await atomicWrite(this.graphPath, JSON.stringify({ edges: this.edges }, null, 2) + "\n");
  }

  listEdges(): Edge[] {
    return [...this.edges];
  }

  private validateEdgeRefs(edge: Pick<Edge, "source" | "target" | "tag">): void {
    if (!this.notes.has(edge.source)) {
      throw new StoreError(400, `Source note "${edge.source}" does not exist.`);
    }
    if (!this.notes.has(edge.target)) {
      throw new StoreError(400, `Target note "${edge.target}" does not exist.`);
    }
    if (!this.getTag(edge.tag)) {
      throw new StoreError(400, `Edge tag "${edge.tag}" is not in the tag registry.`);
    }
  }

  private nextEdgeId(): string {
    let n = this.edges.length + 1;
    while (true) {
      const id = `e_${String(n).padStart(4, "0")}`;
      if (!this.edges.find((e) => e.id === id)) return id;
      n += 1;
    }
  }

  async createEdge(input: {
    source: string;
    target: string;
    tag: string;
    weight?: number;
    directed?: boolean;
    id?: string;
  }): Promise<Edge> {
    this.validateEdgeRefs(input);
    const id = input.id ?? this.nextEdgeId();
    if (this.edges.find((e) => e.id === id)) {
      throw new StoreError(409, `Edge "${id}" already exists.`);
    }
    const edge: Edge = {
      id,
      source: input.source,
      target: input.target,
      tag: input.tag,
      weight: input.weight ?? 1,
      directed: input.directed ?? true,
    };
    this.edges.push(edge);
    await this.persistEdges();
    this.emit();
    return edge;
  }

  async updateEdge(
    id: string,
    patch: Partial<Pick<Edge, "tag" | "weight" | "directed" | "source" | "target">>,
  ): Promise<Edge> {
    const edge = this.edges.find((e) => e.id === id);
    if (!edge) throw new StoreError(404, `Edge "${id}" not found.`);
    const next: Edge = { ...edge, ...patch };
    this.validateEdgeRefs(next);
    Object.assign(edge, next);
    await this.persistEdges();
    this.emit();
    return edge;
  }

  async deleteEdge(id: string): Promise<void> {
    const before = this.edges.length;
    this.edges = this.edges.filter((e) => e.id !== id);
    if (this.edges.length === before) throw new StoreError(404, `Edge "${id}" not found.`);
    await this.persistEdges();
    this.emit();
  }

  // ---------- graph payload ----------

  snapshot() {
    return {
      nodes: this.listNotes(),
      edges: this.listEdges(),
      tags: this.listTags(),
    };
  }
}
