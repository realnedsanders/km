import type { Edge, GraphPayload, NoteMeta, TagViewMap } from "./types.js";
import { tagViewOf } from "./types.js";

export interface VisibleGraph {
  nodes: NoteMeta[];
  edges: Edge[];
  hiddenTagIds: Set<string>;
}

/**
 * Apply per-tag `hide` facets: drop nodes carrying a hidden tag and any edges
 * either touching a dropped node or typed with a hidden tag.
 * Also honors `edges:false` — edges typed with a tag whose `edges` facet is off
 * are filtered out (so layout doesn't count them either).
 */
export function applyFilters(graph: GraphPayload, views: TagViewMap): VisibleGraph {
  const hiddenTagIds = new Set<string>();
  const edgeVisibleTagIds = new Set<string>(); // tags whose edges should render
  for (const tag of graph.tags) {
    const v = tagViewOf(views, tag.id);
    if (v.hide) hiddenTagIds.add(tag.id);
    if (v.edges && !v.hide) edgeVisibleTagIds.add(tag.id);
  }

  const nodes = graph.nodes.filter((n) => !n.tags.some((t) => hiddenTagIds.has(t)));
  const visibleIds = new Set(nodes.map((n) => n.id));
  const edges = graph.edges.filter(
    (e) => edgeVisibleTagIds.has(e.tag) && visibleIds.has(e.source) && visibleIds.has(e.target),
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

/** Tag ids whose `hull` facet is on — drives bubbleset rendering. */
export function hullTagIds(views: TagViewMap): string[] {
  return Object.entries(views)
    .filter(([, v]) => v.hull && !v.hide)
    .map(([id]) => id);
}

/** Tag ids whose `edges` facet is on — drives edge inclusion in the canvas. */
export function visibleEdgeTagIds(views: TagViewMap, allTagIds: string[]): Set<string> {
  const out = new Set<string>();
  for (const id of allTagIds) {
    const v = tagViewOf(views, id);
    if (v.edges && !v.hide) out.add(id);
  }
  return out;
}
