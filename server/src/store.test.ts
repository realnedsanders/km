import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Store, StoreError } from "./store.js";

let dir: string;
let store: Store;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "km-store-"));
  store = new Store({ dataDir: dir });
  await store.init();
});

afterEach(async () => {
  await store.close();
  await rm(dir, { recursive: true, force: true });
});

describe("Store tags", () => {
  it("creates and lists tags", async () => {
    await store.createTag({ id: "biology", color: "#00ff00" });
    expect(store.listTags()).toHaveLength(1);
    expect(store.getTag("biology")?.color).toBe("#00ff00");
  });

  it("rejects duplicate tag ids", async () => {
    await store.createTag({ id: "x" });
    await expect(store.createTag({ id: "x" })).rejects.toBeInstanceOf(StoreError);
  });

  it("rejects deleting a tag in use by a node", async () => {
    await store.createTag({ id: "topic" });
    await store.createNote({ id: "n1", tags: ["topic"] });
    await expect(store.deleteTag("topic")).rejects.toMatchObject({ statusCode: 409 });
  });

  it("rejects deleting a tag in use by an edge", async () => {
    await store.createTag({ id: "link" });
    await store.createNote({ id: "a" });
    await store.createNote({ id: "b" });
    await store.createEdge({ source: "a", target: "b", tag: "link" });
    await expect(store.deleteTag("link")).rejects.toMatchObject({ statusCode: 409 });
  });

  it("allows deleting an unused tag", async () => {
    await store.createTag({ id: "unused" });
    await store.deleteTag("unused");
    expect(store.getTag("unused")).toBeUndefined();
  });
});

describe("Store notes", () => {
  it("creates a note and validates tag references", async () => {
    await expect(store.createNote({ id: "n", tags: ["ghost"] })).rejects.toMatchObject({
      statusCode: 400,
    });
    await store.createTag({ id: "real" });
    const n = await store.createNote({ id: "n", tags: ["real"], body: "hello" });
    expect(n.tags).toEqual(["real"]);
    expect(store.listNotes().map((m) => m.id)).toContain("n");
  });

  it("prunes edges when a note is deleted", async () => {
    await store.createTag({ id: "t" });
    await store.createNote({ id: "a" });
    await store.createNote({ id: "b" });
    await store.createEdge({ source: "a", target: "b", tag: "t" });
    expect(store.listEdges()).toHaveLength(1);
    await store.deleteNote("a");
    expect(store.listEdges()).toHaveLength(0);
  });

  it("renames a note and rewrites edges", async () => {
    await store.createTag({ id: "t" });
    await store.createNote({ id: "old" });
    await store.createNote({ id: "other" });
    await store.createEdge({ source: "old", target: "other", tag: "t" });
    await store.renameNote("old", "fresh");
    expect(
      store
        .listNotes()
        .map((m) => m.id)
        .sort(),
    ).toEqual(["fresh", "other"]);
    expect(store.listEdges()[0]?.source).toBe("fresh");
  });
});

describe("Store edges", () => {
  it("rejects edges with unknown tag, source, or target", async () => {
    await store.createTag({ id: "t" });
    await store.createNote({ id: "a" });
    await store.createNote({ id: "b" });
    await expect(
      store.createEdge({ source: "a", target: "b", tag: "ghost" }),
    ).rejects.toMatchObject({ statusCode: 400 });
    await expect(
      store.createEdge({ source: "ghost", target: "b", tag: "t" }),
    ).rejects.toMatchObject({ statusCode: 400 });
    await expect(
      store.createEdge({ source: "a", target: "ghost", tag: "t" }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("updates edge tag/weight/directed", async () => {
    await store.createTag({ id: "t1" });
    await store.createTag({ id: "t2" });
    await store.createNote({ id: "a" });
    await store.createNote({ id: "b" });
    const e = await store.createEdge({ source: "a", target: "b", tag: "t1" });
    const updated = await store.updateEdge(e.id, { tag: "t2", weight: 2.5, directed: false });
    expect(updated.tag).toBe("t2");
    expect(updated.weight).toBe(2.5);
    expect(updated.directed).toBe(false);
  });
});

describe("Store snapshot", () => {
  it("returns nodes, edges, and tags together", async () => {
    await store.createTag({ id: "t" });
    await store.createNote({ id: "a", tags: ["t"] });
    await store.createNote({ id: "b" });
    await store.createEdge({ source: "a", target: "b", tag: "t" });
    const snap = store.snapshot();
    expect(snap.nodes).toHaveLength(2);
    expect(snap.edges).toHaveLength(1);
    expect(snap.tags).toHaveLength(1);
  });
});
