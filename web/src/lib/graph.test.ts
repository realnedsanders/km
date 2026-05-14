import { describe, expect, it } from "vitest";
import { applyFilters, bfsNeighborhood, groupTags, indexTagId } from "./graph.js";
import type { GraphPayload, TagRoleMap } from "./types.js";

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
  it("returns the full graph when no filter is set", () => {
    const out = applyFilters(sample, {});
    expect(out.nodes).toHaveLength(4);
    expect(out.edges).toHaveLength(3);
  });

  it("hides nodes carrying a filter-off tag and dangling edges", () => {
    const roles: TagRoleMap = { x: { kind: "filter-off" } };
    const out = applyFilters(sample, roles);
    expect(out.nodes.map((n) => n.id).sort()).toEqual(["b", "d"]);
    // No edges remain because b→c and c→d both touch a hidden node.
    expect(out.edges).toHaveLength(0);
  });

  it("hides edges whose tag is filtered off", () => {
    const out = applyFilters(sample, { blocks: { kind: "filter-off" } });
    expect(out.edges.map((e) => e.id).sort()).toEqual(["e1", "e2"]);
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

describe("role helpers", () => {
  it("indexTagId picks the single index tag", () => {
    expect(indexTagId({ x: { kind: "index" }, y: { kind: "default" } })).toBe("x");
    expect(indexTagId({})).toBe(null);
  });

  it("groupTags returns ids with colors", () => {
    const roles: TagRoleMap = {
      x: { kind: "group", color: "#ff0000" },
      y: { kind: "group", color: "#00ff00" },
      z: { kind: "default" },
    };
    const groups = groupTags(roles);
    expect(groups).toEqual([
      { id: "x", color: "#ff0000" },
      { id: "y", color: "#00ff00" },
    ]);
  });
});
