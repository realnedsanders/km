import { describe, expect, it } from "vitest";
import { metaOf, parseNote, serializeNote } from "./frontmatter.js";

describe("parseNote", () => {
  it("parses title and tags from frontmatter", () => {
    const note = parseNote(
      "photo",
      "---\ntitle: Photosynthesis\ntags: [biology, energy]\n---\nbody text\n",
    );
    expect(note.id).toBe("photo");
    expect(note.title).toBe("Photosynthesis");
    expect(note.tags).toEqual(["biology", "energy"]);
    expect(note.body.trim()).toBe("body text");
  });

  it("falls back to id when title is missing", () => {
    const note = parseNote("foo", "---\ntags: [x]\n---\nhi\n");
    expect(note.title).toBe("foo");
    expect(note.tags).toEqual(["x"]);
  });

  it("treats missing frontmatter as empty tags", () => {
    const note = parseNote("plain", "just markdown body\n");
    expect(note.tags).toEqual([]);
    expect(note.title).toBe("plain");
    expect(note.body).toContain("just markdown body");
  });

  it("ignores non-string entries in tags array", () => {
    const note = parseNote("mixed", "---\ntags:\n  - alpha\n  - 42\n  - beta\n---\n");
    expect(note.tags).toEqual(["alpha", "beta"]);
  });
});

describe("serializeNote", () => {
  it("round-trips body and tags without writing redundant title", () => {
    const original = {
      id: "n1",
      title: "n1",
      tags: ["x", "y"],
      body: "content\n",
    };
    const raw = serializeNote(original);
    expect(raw).toContain("tags:");
    expect(raw).not.toContain("title:");
    const parsed = parseNote("n1", raw);
    expect(parsed.tags).toEqual(["x", "y"]);
    expect(parsed.body.trim()).toBe("content");
  });

  it("writes title only when it differs from id", () => {
    const note = { id: "abc", title: "Pretty Name", tags: [], body: "hi" };
    expect(serializeNote(note)).toContain("title: Pretty Name");
  });

  it("emits bare markdown when there is no frontmatter to write", () => {
    const note = { id: "id", title: "id", tags: [], body: "raw body" };
    expect(serializeNote(note)).toBe("raw body\n");
  });
});

describe("metaOf", () => {
  it("strips the body", () => {
    const meta = metaOf({ id: "x", title: "X", tags: ["t"], body: "huge body" });
    expect(meta).toEqual({ id: "x", title: "X", tags: ["t"] });
  });
});
