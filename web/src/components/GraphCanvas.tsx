import { useEffect, useRef } from "react";
import cytoscape, { type Core, type ElementDefinition, type EventObject } from "cytoscape";
// @ts-ignore plugin has no types
import fcose from "cytoscape-fcose";
// @ts-ignore plugin has no types
import dagre from "cytoscape-dagre";
// @ts-ignore plugin has no types
import bubbleSets from "cytoscape-bubblesets";
import type { Edge, NoteMeta, Tag, TagViewMap } from "../lib/types.js";
import { hullTagIds } from "../lib/graph.js";

let registered = false;
function registerPlugins() {
  if (registered) return;
  cytoscape.use(fcose);
  cytoscape.use(dagre);
  cytoscape.use(bubbleSets);
  registered = true;
}

export type LayoutMode = "force" | "tree" | "ring";

const INDEX_PARENT_ID = "__index_cluster__";

export interface GraphCanvasProps {
  nodes: NoteMeta[];
  edges: Edge[];
  tags: Tag[];
  views: TagViewMap;
  indexTagId: string | null;
  layoutMode: LayoutMode;
  selectedNoteId: string | null;
  pendingEdgeSourceId: string | null;
  onSelectNode: (id: string | null) => void;
  onDoubleClickNode: (id: string) => void;
  onContextMenu: (
    target: { kind: "node"; id: string } | { kind: "edge"; id: string } | { kind: "background" },
    point: { x: number; y: number },
  ) => void;
}

export function GraphCanvas(props: GraphCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<Core | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const bbRef = useRef<any>(null);
  const bbPathsRef = useRef<unknown[]>([]);
  const propsRef = useRef(props);
  propsRef.current = props;

  // mount cytoscape once
  useEffect(() => {
    if (!containerRef.current) return;
    registerPlugins();
    const cy = cytoscape({
      container: containerRef.current,
      wheelSensitivity: 0.2,
      style: [
        {
          selector: "node",
          style: {
            "background-color": "#3a3f4b",
            label: "data(label)",
            color: "#e6e6e6",
            "font-size": 11,
            "text-valign": "bottom",
            "text-margin-y": 6,
            "text-outline-color": "#1a1c22",
            "text-outline-width": 2,
            width: 28,
            height: 28,
            "border-width": 1.5,
            "border-color": "#5a6173",
          },
        },
        {
          selector: "node:selected",
          style: { "border-color": "#f0c34f", "border-width": 3 },
        },
        {
          selector: "node.pending-edge-source",
          style: { "border-color": "#3aa6ff", "border-width": 3 },
        },
        {
          selector: `node#${INDEX_PARENT_ID}`,
          style: {
            "background-opacity": 0.05,
            "background-color": "#f0c34f",
            "border-color": "#f0c34f",
            "border-style": "dashed",
            "border-width": 2,
            label: "data(label)",
            "text-valign": "top",
            "text-halign": "center",
            "font-size": 13,
            color: "#f0c34f",
            "text-margin-y": -8,
            "padding-top": "24",
            "padding-bottom": "24",
            "padding-left": "24",
            "padding-right": "24",
          },
        },
        {
          selector: "edge",
          style: {
            width: "data(weight)",
            "line-color": "data(color)",
            "target-arrow-color": "data(color)",
            "target-arrow-shape": "none",
            "curve-style": "bezier",
            opacity: 0.85,
            label: "data(label)",
            "font-size": 9,
            color: "#a9b1c6",
            "text-rotation": "autorotate" as unknown as number,
            "text-background-color": "#0f1116",
            "text-background-opacity": 0.7,
            "text-background-padding": "2",
          },
        },
        {
          selector: "edge.directed",
          style: { "target-arrow-shape": "triangle" },
        },
        {
          selector: "edge:selected",
          style: { "line-color": "#f0c34f", "target-arrow-color": "#f0c34f", width: 4 },
        },
      ],
      elements: [],
      layout: { name: "preset" },
    });
    cyRef.current = cy;

    cy.on("tap", (evt: EventObject) => {
      if (evt.target === cy) propsRef.current.onSelectNode(null);
    });
    cy.on("tap", "node", (evt: EventObject) => {
      const id = evt.target.id();
      if (id === INDEX_PARENT_ID) return;
      propsRef.current.onSelectNode(id);
    });
    cy.on("dbltap", "node", (evt: EventObject) => {
      const id = evt.target.id();
      if (id === INDEX_PARENT_ID) return;
      propsRef.current.onDoubleClickNode(id);
    });
    cy.on("cxttap", "node", (evt: EventObject) => {
      const id = evt.target.id();
      if (id === INDEX_PARENT_ID) return;
      propsRef.current.onContextMenu(
        { kind: "node", id },
        { x: evt.originalEvent.clientX, y: evt.originalEvent.clientY },
      );
    });
    cy.on("cxttap", "edge", (evt: EventObject) => {
      propsRef.current.onContextMenu(
        { kind: "edge", id: evt.target.id() },
        { x: evt.originalEvent.clientX, y: evt.originalEvent.clientY },
      );
    });
    cy.on("cxttap", (evt: EventObject) => {
      if (evt.target === cy) {
        propsRef.current.onContextMenu(
          { kind: "background" },
          { x: evt.originalEvent.clientX, y: evt.originalEvent.clientY },
        );
      }
    });

    return () => {
      cy.destroy();
      cyRef.current = null;
      bbRef.current = null;
      bbPathsRef.current = [];
    };
  }, []);

  // sync elements when graph or roles change
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    const tagsById = new Map(props.tags.map((t) => [t.id, t]));
    const idxTag = props.indexTagId;

    const elements: ElementDefinition[] = [];

    // Compound parent for the index tag — used in 'force' mode to cluster.
    // Skipped in 'tree' mode because breadthfirst doesn't play well with compounds
    // and the hierarchy already conveys the structure.
    const useCompoundIndex = idxTag && props.layoutMode === "force";
    if (useCompoundIndex) {
      const tag = tagsById.get(idxTag!);
      elements.push({
        data: { id: INDEX_PARENT_ID, label: tag?.label ?? idxTag! },
        classes: "index-cluster",
      });
    }

    for (const n of props.nodes) {
      const parent = useCompoundIndex && n.tags.includes(idxTag!) ? INDEX_PARENT_ID : undefined;
      elements.push({
        data: {
          id: n.id,
          label: n.title,
          tags: n.tags,
          ...(parent ? { parent } : {}),
        },
      });
    }

    for (const e of props.edges) {
      const color = tagsById.get(e.tag)?.color ?? "#888888";
      elements.push({
        data: {
          id: e.id,
          source: e.source,
          target: e.target,
          tag: e.tag,
          weight: Math.max(1, Math.min(6, e.weight * 2)),
          color,
          label: tagsById.get(e.tag)?.label ?? e.tag,
        },
        classes: e.directed ? "directed" : undefined,
      });
    }

    cy.batch(() => {
      cy.elements().remove();
      cy.add(elements);
    });

    // Tear down any existing bubblesets — must happen before layout so the canvas overlay clears.
    if (bbPathsRef.current.length > 0) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for (const p of bbPathsRef.current as any[]) {
        try {
          p.remove();
        } catch {
          /* noop */
        }
      }
      bbPathsRef.current = [];
    }

    let layout;
    if (props.layoutMode === "tree" || props.layoutMode === "ring") {
      // Find candidate roots: nodes carrying the index tag.
      const indexCandidateIds: string[] = [];
      if (idxTag) {
        cy.nodes().forEach((n) => {
          if (n.id() === INDEX_PARENT_ID) return;
          const tags = (n.data("tags") as string[] | undefined) ?? [];
          if (tags.includes(idxTag)) indexCandidateIds.push(n.id());
        });
      }

      // Score each candidate by (bridge, total) — bridge counts edges that
      // cross OUT of the index-tagged set (the natural bridges to the rest
      // of the graph); total is the total degree. When the top candidates
      // tie on BOTH bridge and total, we keep them all — multiple roots is
      // more intuitive than picking an arbitrary winner.
      const candidateSet = new Set(indexCandidateIds);
      const rootIds: string[] = [];
      if (indexCandidateIds.length > 0) {
        const scored = indexCandidateIds
          .map((id) => {
            const node = cy.getElementById(id);
            const edges = node.connectedEdges();
            let bridge = 0;
            edges.forEach((e) => {
              const other = e.source().id() === id ? e.target().id() : e.source().id();
              if (!candidateSet.has(other)) bridge += 1;
            });
            return { id, bridge, total: edges.length };
          })
          .sort((a, b) => b.bridge - a.bridge || b.total - a.total || a.id.localeCompare(b.id));
        const best = scored[0]!;
        for (const s of scored) {
          if (s.bridge === best.bridge && s.total === best.total) rootIds.push(s.id);
          else break;
        }
      }

      // Ring mode without an index needs a center anyway — pick the
      // most-connected node so the radial layout has a focal point.
      if (rootIds.length === 0 && props.layoutMode === "ring") {
        let centerId: string | null = null;
        let bestDeg = -1;
        cy.nodes().forEach((n) => {
          if (n.id() === INDEX_PARENT_ID) return;
          const d = n.connectedEdges().length;
          if (d > bestDeg) {
            bestDeg = d;
            centerId = n.id();
          }
        });
        if (centerId) rootIds.push(centerId);
      }

      if (rootIds.length > 0) {
        const rootSelector = rootIds.map((id) => `#${id}`).join(", ");
        layout = cy.layout({
          name: "breadthfirst",
          // @ts-ignore breadthfirst extension options — types say string[] but runtime wants string/collection
          directed: false,
          circle: props.layoutMode === "ring",
          padding: 30,
          spacingFactor: props.layoutMode === "ring" ? 1.6 : 1.4,
          avoidOverlap: true,
          nodeDimensionsIncludeLabels: true,
          animate: true,
          animationDuration: 400,
          maximal: true,
          roots: rootSelector as unknown as string[],
        });
      } else {
        // tree mode without an index → dagre infers hierarchy from edge dirs.
        layout = cy.layout({
          name: "dagre",
          // @ts-ignore dagre extension options
          rankDir: "TB",
          rankSep: 110,
          nodeSep: 70,
          edgeSep: 20,
          padding: 30,
          nodeDimensionsIncludeLabels: true,
          animate: true,
          animationDuration: 400,
        });
      }
    } else {
      layout = cy.layout({
        name: "fcose",
        // @ts-ignore fcose extension options
        quality: "proof",
        randomize: true,
        animate: true,
        animationDuration: 500,
        nodeDimensionsIncludeLabels: true,
        nodeRepulsion: 10000,
        nodeSeparation: 90,
        idealEdgeLength: 140,
        edgeElasticity: 0.45,
        gravity: 0.15,
        gravityRangeCompound: 1.5,
        nestingFactor: 0.6,
        packComponents: true,
        tilingPaddingVertical: 24,
        tilingPaddingHorizontal: 24,
        nodeOverlap: 30,
        uniformNodeDimensions: true,
      });
    }

    // Build bubblesets AFTER the layout settles so the hull traces actual final positions.
    const groupIds = hullTagIds(props.views);
    const buildBubbles = () => {
      if (bbPathsRef.current.length > 0) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        for (const p of bbPathsRef.current as any[]) {
          try {
            p.remove();
          } catch {
            /* noop */
          }
        }
        bbPathsRef.current = [];
      }
      if (groupIds.length === 0) return;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const bb = bbRef.current ?? (cy as any).bubbleSets();
      bbRef.current = bb;
      for (const tagId of groupIds) {
        const color = tagsById.get(tagId)?.color ?? "#888888";
        const matching = cy.nodes().filter((n) => {
          if (n.id() === INDEX_PARENT_ID) return false;
          const tags = (n.data("tags") as string[] | undefined) ?? [];
          return tags.includes(tagId);
        });
        if (matching.length === 0) continue;
        const path = bb.addPath(matching, null, null, {
          style: {
            fill: hexToRgba(color, 0.18),
            stroke: color,
            strokeWidth: 2,
          },
          virtualEdges: true,
        });
        bbPathsRef.current.push(path);
      }
    };

    layout.one("layoutstop", buildBubbles);
    layout.run();
  }, [props.nodes, props.edges, props.tags, props.views, props.indexTagId, props.layoutMode]);

  // pending-edge-source highlight without re-layout
  const { pendingEdgeSourceId, selectedNoteId } = props;
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.nodes().removeClass("pending-edge-source");
    if (pendingEdgeSourceId) {
      cy.getElementById(pendingEdgeSourceId).addClass("pending-edge-source");
    }
  }, [pendingEdgeSourceId]);

  // selection highlight
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.elements().unselect();
    if (selectedNoteId) {
      cy.getElementById(selectedNoteId).select();
    }
  }, [selectedNoteId]);

  return <div ref={containerRef} style={{ width: "100%", height: "100%" }} />;
}

function hexToRgba(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return `rgba(136,136,136,${alpha})`;
  const value = m[1]!;
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}
