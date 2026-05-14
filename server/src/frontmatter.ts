import matter from "gray-matter";
import type { Note, NoteMeta } from "./types.js";

export function parseNote(id: string, raw: string): Note {
  const parsed = matter(raw);
  const data = (parsed.data ?? {}) as Record<string, unknown>;
  const title = typeof data.title === "string" && data.title.length > 0 ? data.title : id;
  const tags = Array.isArray(data.tags)
    ? (data.tags.filter((t) => typeof t === "string") as string[])
    : [];
  return { id, title, tags, body: parsed.content.replace(/^\n/, "") };
}

export function serializeNote(note: Note): string {
  const fm: Record<string, unknown> = {};
  if (note.title && note.title !== note.id) fm.title = note.title;
  if (note.tags.length > 0) fm.tags = note.tags;
  const body = note.body.endsWith("\n") ? note.body : note.body + "\n";
  if (Object.keys(fm).length === 0) return body;
  return matter.stringify(body, fm);
}

export function metaOf(note: Note): NoteMeta {
  return { id: note.id, title: note.title, tags: note.tags };
}
