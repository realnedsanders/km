import type { Edge, GraphPayload, Note, Tag } from "./types.js";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { "content-type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      body = await res.text();
    }
    throw new Error(
      typeof body === "object" && body && "error" in body
        ? String((body as { error: unknown }).error)
        : `HTTP ${res.status}`,
    );
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  graph: () => req<GraphPayload>("/api/graph"),
  note: (id: string) => req<Note>(`/api/notes/${encodeURIComponent(id)}`),
  createNote: (body: { id: string; title?: string; tags?: string[]; body?: string }) =>
    req<Note>("/api/notes", { method: "POST", body: JSON.stringify(body) }),
  updateNote: (id: string, patch: { title?: string; tags?: string[]; body?: string }) =>
    req<Note>(`/api/notes/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(patch),
    }),
  renameNote: (id: string, newId: string) =>
    req<Note>(`/api/notes/${encodeURIComponent(id)}/rename`, {
      method: "POST",
      body: JSON.stringify({ id: newId }),
    }),
  deleteNote: (id: string) =>
    req<void>(`/api/notes/${encodeURIComponent(id)}`, { method: "DELETE" }),
  createTag: (body: { id: string; label?: string; color?: string }) =>
    req<Tag>("/api/tags", { method: "POST", body: JSON.stringify(body) }),
  updateTag: (id: string, patch: { label?: string; color?: string }) =>
    req<Tag>(`/api/tags/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
  deleteTag: (id: string) => req<void>(`/api/tags/${encodeURIComponent(id)}`, { method: "DELETE" }),
  createEdge: (body: {
    source: string;
    target: string;
    tag: string;
    weight?: number;
    directed?: boolean;
  }) => req<Edge>("/api/edges", { method: "POST", body: JSON.stringify(body) }),
  updateEdge: (
    id: string,
    patch: { tag?: string; weight?: number; directed?: boolean; source?: string; target?: string },
  ) =>
    req<Edge>(`/api/edges/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
  deleteEdge: (id: string) =>
    req<void>(`/api/edges/${encodeURIComponent(id)}`, { method: "DELETE" }),
};
