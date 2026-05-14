import { describe, expect, it } from "vitest";
import { applyFilters, bfsNeighborhood, hullTagIds, visibleEdgeTagIds } from "./graph.js";
import type { GraphPayload, TagViewMap } from "./types.js";

const sample: GraphPayload = {
  nodes: [
    { id: "a", title: "A", tags: ["x"] },
    { id: "b", title: "B", tags: ["y"] },
    { id: "c", title: "C", tags: ["x", "y"] },
    { id: "d", title: "D", tags: [] },
  ],
  edges: [
    { id: "e1", source: "a", target: "b", tag: "rel", weight: 1, directed: true },
    { id: "e2", source: "b", target: "c", tag: "rel", weight: 1, directed: true },
    { id: "e3", source: "c", target: "d", tag: "blocks", weight: 1, directed: true },
  ],
  tags: [
    { id: "x", label: "x", color: "#111111" },
    { id: "y", label: "y", color: "#222222" },
    { id: "rel", label: "rel", color: "#333333" },
    { id: "blocks", label: "blocks", color: "#444444" },
  ],
};

describe("applyFilters", () => {
  it("returns the full graph when no facets are set (defaults: edges on, hide off)", () => {
    const out = applyFilters(sample, {});
    expect(out.nodes).toHaveLength(4);
    expect(out.edges).toHaveLength(3);
  });

  it("hides nodes carrying a hide-tagged tag and drops dangling edges", () => {
    const views: TagViewMap = { x: { hull: false, edges: true, hide: true } };
    const out = applyFilters(sample, views);
    expect(out.nodes.map((n) => n.id).sort()).toEqual(["b", "d"]);
    // b→c is gone (c hidden); c→d gone (c hidden); a→b gone (a hidden).
    expect(out.edges).toHaveLength(0);
  });

  it("drops edges whose tag has edges:false", () => {
    const views: TagViewMap = { blocks: { hull: false, edges: false, hide: false } };
    const out = applyFilters(sample, views);
    expect(out.edges.map((e) => e.id).sort()).toEqual(["e1", "e2"]);
  });

  it("hide overrides edges:true on the same tag", () => {
    const views: TagViewMap = { rel: { hull: false, edges: true, hide: true } };
    const out = applyFilters(sample, views);
    // rel edges hidden because tag is hidden; the only surviving edge is e3 (blocks).
    expect(out.edges.map((e) => e.id)).toEqual(["e3"]);
  });
});

describe("bfsNeighborhood", () => {
  it("returns only the root when depth is 0", () => {
    const v = applyFilters(sample, {});
    const out = bfsNeighborhood(v, "a", 0);
    expect(out.nodes.map((n) => n.id)).toEqual(["a"]);
  });

  it("walks one hop at depth 1 regardless of direction", () => {
    const v = applyFilters(sample, {});
    const out = bfsNeighborhood(v, "b", 1);
    expect(out.nodes.map((n) => n.id).sort()).toEqual(["a", "b", "c"]);
  });

  it("expands to the full chain at depth 3", () => {
    const v = applyFilters(sample, {});
    const out = bfsNeighborhood(v, "a", 3);
    expect(out.nodes.map((n) => n.id).sort()).toEqual(["a", "b", "c", "d"]);
  });
});

describe("hullTagIds", () => {
  it("returns only tags with hull:true and hide:false", () => {
    const views: TagViewMap = {
      x: { hull: true, edges: true, hide: false },
      y: { hull: true, edges: true, hide: true }, // hidden — hull suppressed
      rel: { hull: false, edges: true, hide: false },
    };
    expect(hullTagIds(views).sort()).toEqual(["x"]);
  });

  it("returns empty for an empty view map", () => {
    expect(hullTagIds({})).toEqual([]);
  });
});

describe("visibleEdgeTagIds", () => {
  const allIds = ["x", "y", "rel", "blocks"];

  it("defaults edges to visible when no entry exists", () => {
    const out = visibleEdgeTagIds({}, allIds);
    expect([...out].sort()).toEqual(["blocks", "rel", "x", "y"]);
  });

  it("respects edges:false", () => {
    const views: TagViewMap = { rel: { hull: false, edges: false, hide: false } };
    const out = visibleEdgeTagIds(views, allIds);
    expect(out.has("rel")).toBe(false);
    expect(out.has("blocks")).toBe(true);
  });

  it("hide suppresses the tag even if edges:true", () => {
    const views: TagViewMap = { rel: { hull: false, edges: true, hide: true } };
    const out = visibleEdgeTagIds(views, allIds);
    expect(out.has("rel")).toBe(false);
  });
});
