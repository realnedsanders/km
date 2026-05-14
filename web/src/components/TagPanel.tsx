import { useState } from "react";
import type { Tag, TagRoleMap } from "../lib/types.js";
import { ColorPickerPopover } from "./ColorPickerPopover.js";

export interface TagPanelProps {
  tags: Tag[];
  roles: TagRoleMap;
  onRolesChange: (next: TagRoleMap) => void;
  onCreateTag: (input: { id: string; label?: string; color?: string }) => Promise<void>;
  onUpdateTag: (id: string, patch: { color?: string; label?: string }) => Promise<void>;
  onDeleteTag: (id: string) => Promise<void>;
}

export function TagPanel(props: TagPanelProps) {
  const [newId, setNewId] = useState("");
  const [newColor, setNewColor] = useState("#888888");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [colorEditor, setColorEditor] = useState<{ tagId: string; rect: DOMRect } | null>(null);

  function setRole(id: string, role: TagRoleMap[string]): void {
    const next: TagRoleMap = { ...props.roles };
    if (role.kind === "index") {
      for (const k of Object.keys(next)) {
        if (next[k]?.kind === "index") next[k] = { kind: "default" };
      }
    }
    next[id] = role;
    props.onRolesChange(next);
  }

  async function createTag(): Promise<void> {
    if (!newId.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      await props.onCreateTag({ id: newId.trim(), color: newColor });
      setNewId("");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function pickColor(tagId: string, color: string): Promise<void> {
    try {
      await props.onUpdateTag(tagId, { color });
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  const editingTag = colorEditor ? props.tags.find((t) => t.id === colorEditor.tagId) : null;

  return (
    <div className="tag-panel">
      <h3>Tags</h3>
      <div className="tag-list">
        {props.tags.map((tag) => {
          const role = props.roles[tag.id] ?? { kind: "default" };
          const isIndex = role.kind === "index";
          const isFiltered = role.kind === "filter-off";
          const isGrouped = role.kind === "group";
          return (
            <div className={`tag-row${isIndex ? " is-index" : ""}`} key={tag.id}>
              <div className="tag-head">
                <button
                  type="button"
                  className="tag-swatch interactive"
                  style={{ background: tag.color }}
                  onClick={(e) =>
                    setColorEditor({
                      tagId: tag.id,
                      rect: (e.currentTarget as HTMLElement).getBoundingClientRect(),
                    })
                  }
                  title="Change tag color"
                  aria-label={`Change color for ${tag.id}`}
                />
                <span className="tag-name" title={tag.id}>
                  {tag.label}
                </span>
                <button
                  className="ghost"
                  onClick={() => {
                    if (!confirm(`Delete tag "${tag.id}"?`)) return;
                    void props.onDeleteTag(tag.id);
                  }}
                  title="Delete tag (only if unused)"
                  aria-label={`Delete tag ${tag.id}`}
                >
                  ×
                </button>
              </div>
              <div className="tag-roles">
                <button
                  className={role.kind === "default" ? "role-btn active" : "role-btn"}
                  onClick={() => setRole(tag.id, { kind: "default" })}
                  title="No role"
                >
                  none
                </button>
                <button
                  className={isIndex ? "role-btn active" : "role-btn"}
                  onClick={() => setRole(tag.id, isIndex ? { kind: "default" } : { kind: "index" })}
                  title="Use as index — clusters / roots the tree"
                >
                  index
                </button>
                <button
                  className={isGrouped ? "role-btn active group-btn" : "role-btn group-btn"}
                  onClick={() =>
                    setRole(tag.id, isGrouped ? { kind: "default" } : { kind: "group" })
                  }
                  title="Draw a hull around nodes carrying this tag (uses tag color)"
                  style={
                    isGrouped
                      ? { background: tag.color, borderColor: tag.color, color: "#1a1c22" }
                      : undefined
                  }
                >
                  group
                </button>
                <button
                  className={isFiltered ? "role-btn active" : "role-btn"}
                  onClick={() =>
                    setRole(tag.id, isFiltered ? { kind: "default" } : { kind: "filter-off" })
                  }
                  title="Hide nodes & edges with this tag"
                >
                  hide
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <div className="tag-new">
        <input
          placeholder="new-tag-id"
          value={newId}
          onChange={(e) => setNewId(e.target.value)}
          disabled={busy}
        />
        <input
          type="color"
          value={newColor}
          onChange={(e) => setNewColor(e.target.value)}
          disabled={busy}
        />
        <button onClick={() => void createTag()} disabled={busy || !newId.trim()}>
          add tag
        </button>
      </div>
      {err && <div className="error">{err}</div>}
      {colorEditor && editingTag && (
        <ColorPickerPopover
          anchorRect={colorEditor.rect}
          current={editingTag.color}
          onPick={(c) => void pickColor(editingTag.id, c)}
          onClose={() => setColorEditor(null)}
        />
      )}
    </div>
  );
}
