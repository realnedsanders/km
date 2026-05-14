import { useCallback, useEffect, useMemo, useState } from "react";
import { GraphCanvas, type LayoutMode } from "./components/GraphCanvas.js";
import { SidePane } from "./components/SidePane.js";
import { TagPanel } from "./components/TagPanel.js";
import { ContextMenu, type ContextMenuItem } from "./components/ContextMenu.js";
import { api } from "./lib/api.js";
import type { GraphPayload, Tag, TagRoleMap } from "./lib/types.js";
import { applyFilters, bfsNeighborhood } from "./lib/graph.js";

type CtxTarget =
  | { kind: "node"; id: string }
  | { kind: "edge"; id: string }
  | { kind: "background" };

interface CtxState {
  target: CtxTarget;
  x: number;
  y: number;
}

export function App() {
  const [graph, setGraph] = useState<GraphPayload | null>(null);
  const [roles, setRoles] = useState<TagRoleMap>({});
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [rootNodeId, setRootNodeId] = useState<string | null>(null);
  const [depth, setDepth] = useState(2);
  const [pendingEdgeSourceId, setPendingEdgeSourceId] = useState<string | null>(null);
  const [pendingEdgeTag, setPendingEdgeTag] = useState<string | null>(null);
  const [layoutMode, setLayoutMode] = useState<LayoutMode>("force");
  const [ctx, setCtx] = useState<CtxState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const next = await api.graph();
      setGraph(next);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const es = new EventSource("/api/events");
    es.onmessage = (evt) => {
      if (evt.data === "change") void refresh();
    };
    es.onerror = () => {
      // browser will auto-reconnect
    };
    return () => es.close();
  }, [refresh]);

  const visible = useMemo(() => {
    if (!graph) return null;
    const filtered = applyFilters(graph, roles);
    if (rootNodeId) return bfsNeighborhood(filtered, rootNodeId, depth);
    return filtered;
  }, [graph, roles, rootNodeId, depth]);

  const handleSelectNode = useCallback(
    (id: string | null) => {
      setSelectedNoteId(id);
      if (!id || !pendingEdgeSourceId || !pendingEdgeTag) return;
      if (id === pendingEdgeSourceId) {
        setError("Edge source and target must differ.");
        return;
      }
      const source = pendingEdgeSourceId;
      const tag = pendingEdgeTag;
      void (async () => {
        try {
          await api.createEdge({ source, target: id, tag, directed: true, weight: 1 });
          setPendingEdgeSourceId(null);
          setPendingEdgeTag(null);
          await refresh();
        } catch (e) {
          setError((e as Error).message);
        }
      })();
    },
    [pendingEdgeSourceId, pendingEdgeTag, refresh],
  );

  const handleDoubleClickNode = useCallback((id: string) => {
    setRootNodeId(id);
  }, []);

  const handleContextMenu = useCallback((target: CtxTarget, point: { x: number; y: number }) => {
    setCtx({ target, x: point.x, y: point.y });
  }, []);

  function startAddEdge(sourceId: string): void {
    if (!graph) return;
    if (graph.tags.length === 0) {
      setError("Create a tag first — edges live on tags.");
      return;
    }
    const tagId = window.prompt(
      `New edge from "${sourceId}". Enter tag id for the edge (${graph.tags
        .map((t) => t.id)
        .join(", ")}):`,
      graph.tags[0]?.id ?? "",
    );
    if (!tagId) return;
    if (!graph.tags.find((t) => t.id === tagId)) {
      setError(`Tag "${tagId}" not in registry.`);
      return;
    }
    setPendingEdgeSourceId(sourceId);
    setPendingEdgeTag(tagId);
  }

  async function renameNode(oldId: string): Promise<void> {
    const newId = window.prompt(`Rename "${oldId}" → new id:`, oldId);
    if (!newId || newId === oldId) return;
    try {
      await api.renameNote(oldId, newId);
      if (selectedNoteId === oldId) setSelectedNoteId(newId);
      if (rootNodeId === oldId) setRootNodeId(newId);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function deleteNode(id: string): Promise<void> {
    if (!confirm(`Delete note "${id}"? Edges touching it will be pruned.`)) return;
    try {
      await api.deleteNote(id);
      if (selectedNoteId === id) setSelectedNoteId(null);
      if (rootNodeId === id) setRootNodeId(null);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function createNote(): Promise<void> {
    const id = window.prompt("New note id (filename, no .md):", "");
    if (!id) return;
    try {
      await api.createNote({ id, body: `# ${id}\n` });
      setSelectedNoteId(id);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function editEdgeTag(edgeId: string): Promise<void> {
    if (!graph) return;
    const edge = graph.edges.find((e) => e.id === edgeId);
    if (!edge) return;
    const tag = window.prompt(`Edge tag (${graph.tags.map((t) => t.id).join(", ")}):`, edge.tag);
    if (!tag || tag === edge.tag) return;
    try {
      await api.updateEdge(edgeId, { tag });
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function editEdgeWeight(edgeId: string): Promise<void> {
    if (!graph) return;
    const edge = graph.edges.find((e) => e.id === edgeId);
    if (!edge) return;
    const value = window.prompt("Edge weight (positive number):", String(edge.weight));
    if (!value) return;
    const weight = Number(value);
    if (!Number.isFinite(weight) || weight <= 0) {
      setError("Weight must be a positive number.");
      return;
    }
    try {
      await api.updateEdge(edgeId, { weight });
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function toggleEdgeDirection(edgeId: string): Promise<void> {
    if (!graph) return;
    const edge = graph.edges.find((e) => e.id === edgeId);
    if (!edge) return;
    try {
      await api.updateEdge(edgeId, { directed: !edge.directed });
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function deleteEdge(edgeId: string): Promise<void> {
    if (!confirm(`Delete edge "${edgeId}"?`)) return;
    try {
      await api.deleteEdge(edgeId);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function ctxItems(): ContextMenuItem[] {
    if (!ctx) return [];
    if (ctx.target.kind === "node") {
      const id = ctx.target.id;
      return [
        { label: `Open "${id}"`, onClick: () => setSelectedNoteId(id) },
        { label: "Set as graph root", onClick: () => setRootNodeId(id) },
        { label: "Add outgoing edge…", onClick: () => startAddEdge(id) },
        { label: "Rename…", onClick: () => void renameNode(id) },
        { label: "Delete", onClick: () => void deleteNode(id), danger: true },
      ];
    }
    if (ctx.target.kind === "edge") {
      const id = ctx.target.id;
      return [
        { label: "Change tag…", onClick: () => void editEdgeTag(id) },
        { label: "Set weight…", onClick: () => void editEdgeWeight(id) },
        { label: "Toggle direction", onClick: () => void toggleEdgeDirection(id) },
        { label: "Delete edge", onClick: () => void deleteEdge(id), danger: true },
      ];
    }
    return [
      { label: "New note…", onClick: () => void createNote() },
      ...(rootNodeId ? [{ label: "Show full graph", onClick: () => setRootNodeId(null) }] : []),
    ];
  }

  async function onCreateTag(input: { id: string; label?: string; color?: string }) {
    await api.createTag(input);
    await refresh();
  }

  async function onDeleteTag(id: string) {
    try {
      await api.deleteTag(id);
      const next = { ...roles };
      delete next[id];
      setRoles(next);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <strong>km</strong>
        <button onClick={() => void createNote()}>+ note</button>
        <label>
          layout
          <select value={layoutMode} onChange={(e) => setLayoutMode(e.target.value as LayoutMode)}>
            <option value="force">force</option>
            <option value="tree">tree</option>
          </select>
        </label>
        {rootNodeId && (
          <>
            <span className="root-pill">
              root: <code>{rootNodeId}</code>
              <button onClick={() => setRootNodeId(null)}>×</button>
            </span>
            <label>
              depth
              <input
                type="number"
                min={1}
                max={6}
                value={depth}
                onChange={(e) => setDepth(Math.max(1, Math.min(6, Number(e.target.value) || 1)))}
              />
            </label>
          </>
        )}
        {pendingEdgeSourceId && (
          <span className="pending-pill">
            click target node for edge from <code>{pendingEdgeSourceId}</code> (
            <code>{pendingEdgeTag}</code>)
            <button
              onClick={() => {
                setPendingEdgeSourceId(null);
                setPendingEdgeTag(null);
              }}
            >
              cancel
            </button>
          </span>
        )}
        <span className="spacer" />
        <button onClick={() => void refresh()}>refresh</button>
      </header>
      <main>
        <aside className="left">
          <TagPanel
            tags={graph?.tags ?? ([] as Tag[])}
            roles={roles}
            onRolesChange={setRoles}
            onCreateTag={onCreateTag}
            onDeleteTag={onDeleteTag}
          />
        </aside>
        <section className="canvas-wrap">
          {visible ? (
            <GraphCanvas
              nodes={visible.nodes}
              edges={visible.edges}
              tags={graph?.tags ?? []}
              roles={roles}
              layoutMode={layoutMode}
              selectedNoteId={selectedNoteId}
              pendingEdgeSourceId={pendingEdgeSourceId}
              onSelectNode={handleSelectNode}
              onDoubleClickNode={handleDoubleClickNode}
              onContextMenu={handleContextMenu}
            />
          ) : (
            <div className="empty">Loading graph…</div>
          )}
        </section>
        <SidePane
          noteId={selectedNoteId}
          tags={graph?.tags ?? []}
          onChange={refresh}
          onClose={() => setSelectedNoteId(null)}
        />
      </main>
      {error && (
        <div className="toast error" onClick={() => setError(null)}>
          {error}
        </div>
      )}
      {ctx && <ContextMenu x={ctx.x} y={ctx.y} items={ctxItems()} onDismiss={() => setCtx(null)} />}
    </div>
  );
}
