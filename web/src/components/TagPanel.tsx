import { useState } from "react";
import type { Tag, TagRoleMap } from "../lib/types.js";

const GROUP_COLORS = ["#e06c75", "#56b6c2", "#98c379", "#c678dd", "#d19a66"];

export interface TagPanelProps {
  tags: Tag[];
  roles: TagRoleMap;
  onRolesChange: (next: TagRoleMap) => void;
  onCreateTag: (input: { id: string; label?: string; color?: string }) => Promise<void>;
  onDeleteTag: (id: string) => Promise<void>;
}

export function TagPanel(props: TagPanelProps) {
  const [newId, setNewId] = useState("");
  const [newColor, setNewColor] = useState("#888888");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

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

  return (
    <div className="tag-panel">
      <h3>Tags</h3>
      <div className="tag-list">
        {props.tags.map((tag) => {
          const role = props.roles[tag.id] ?? { kind: "default" };
          return (
            <div className="tag-row" key={tag.id}>
              <span className="tag-swatch" style={{ background: tag.color }} />
              <span className="tag-name" title={tag.id}>
                {tag.label}
              </span>
              <div className="tag-roles">
                <button
                  className={role.kind === "default" ? "active" : ""}
                  onClick={() => setRole(tag.id, { kind: "default" })}
                  title="No role"
                >
                  —
                </button>
                <button
                  className={role.kind === "index" ? "active" : ""}
                  onClick={() => setRole(tag.id, { kind: "index" })}
                  title="Use as index (clusters nodes carrying this tag)"
                >
                  index
                </button>
                <select
                  value={role.kind === "group" ? role.color : ""}
                  onChange={(e) => {
                    if (e.target.value === "") setRole(tag.id, { kind: "default" });
                    else setRole(tag.id, { kind: "group", color: e.target.value });
                  }}
                  title="Group hull color"
                >
                  <option value="">group…</option>
                  {GROUP_COLORS.map((c) => (
                    <option key={c} value={c} style={{ background: c }}>
                      {c}
                    </option>
                  ))}
                </select>
                <button
                  className={role.kind === "filter-off" ? "active" : ""}
                  onClick={() =>
                    setRole(
                      tag.id,
                      role.kind === "filter-off" ? { kind: "default" } : { kind: "filter-off" },
                    )
                  }
                  title="Hide nodes & edges with this tag"
                >
                  hide
                </button>
                <button
                  className="danger"
                  onClick={() => {
                    if (!confirm(`Delete tag "${tag.id}"?`)) return;
                    void props.onDeleteTag(tag.id);
                  }}
                  title="Delete tag (only if unused)"
                >
                  ×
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
    </div>
  );
}
