import type { Edge, GraphPayload, NoteMeta, TagRoleMap } from "./types.js";

export interface VisibleGraph {
  nodes: NoteMeta[];
  edges: Edge[];
  hiddenTagIds: Set<string>;
}

export function applyFilters(graph: GraphPayload, roles: TagRoleMap): VisibleGraph {
  const hiddenTagIds = new Set<string>(
    Object.entries(roles)
      .filter(([, role]) => role.kind === "filter-off")
      .map(([id]) => id),
  );
  const nodes = graph.nodes.filter((n) => !n.tags.some((t) => hiddenTagIds.has(t)));
  const visibleIds = new Set(nodes.map((n) => n.id));
  const edges = graph.edges.filter(
    (e) => !hiddenTagIds.has(e.tag) && visibleIds.has(e.source) && visibleIds.has(e.target),
  );
  return { nodes, edges, hiddenTagIds };
}

export function bfsNeighborhood(graph: VisibleGraph, rootId: string, depth: number): VisibleGraph {
  const visited = new Map<string, number>();
  visited.set(rootId, 0);
  const adj = new Map<string, Set<string>>();
  for (const e of graph.edges) {
    if (!adj.has(e.source)) adj.set(e.source, new Set());
    if (!adj.has(e.target)) adj.set(e.target, new Set());
    adj.get(e.source)!.add(e.target);
    adj.get(e.target)!.add(e.source);
  }
  const queue: string[] = [rootId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const d = visited.get(cur)!;
    if (d >= depth) continue;
    for (const next of adj.get(cur) ?? []) {
      if (!visited.has(next)) {
        visited.set(next, d + 1);
        queue.push(next);
      }
    }
  }
  const nodes = graph.nodes.filter((n) => visited.has(n.id));
  const nodeIds = new Set(nodes.map((n) => n.id));
  const edges = graph.edges.filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target));
  return { nodes, edges, hiddenTagIds: graph.hiddenTagIds };
}

export function indexTagId(roles: TagRoleMap): string | null {
  for (const [id, role] of Object.entries(roles)) {
    if (role.kind === "index") return id;
  }
  return null;
}

export function groupTags(roles: TagRoleMap): Array<{ id: string; color: string }> {
  const out: Array<{ id: string; color: string }> = [];
  for (const [id, role] of Object.entries(roles)) {
    if (role.kind === "group") out.push({ id, color: role.color });
  }
  return out;
}
