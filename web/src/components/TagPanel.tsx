import { useState } from "react";
import type { Tag, TagView, TagViewMap } from "../lib/types.js";
import { tagViewOf } from "../lib/types.js";
import { ColorPickerPopover } from "./ColorPickerPopover.js";

export interface TagPanelProps {
  tags: Tag[];
  views: TagViewMap;
  indexTagId: string | null;
  onSetTagView: (tagId: string, patch: Partial<TagView>) => void;
  onSetIndex: (tagId: string | null) => void;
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
      <p className="tag-hint">
        Each tag is a category. <strong>Members</strong> form a hull (face); <strong>edges</strong>{" "}
        live on tags (1-cells inside the face).
      </p>
      <div className="tag-list">
        {props.tags.map((tag) => {
          const view = tagViewOf(props.views, tag.id);
          const isIndex = props.indexTagId === tag.id;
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
              <div className="tag-facets">
                <button
                  className={`facet-btn${view.hull ? " active" : ""}`}
                  onClick={() => props.onSetTagView(tag.id, { hull: !view.hull })}
                  title="Draw a hull around members (the 2-cell / face)"
                  style={
                    view.hull
                      ? { background: tag.color, borderColor: tag.color, color: "#1a1c22" }
                      : undefined
                  }
                >
                  hull
                </button>
                <button
                  className={`facet-btn${view.edges ? " active" : ""}`}
                  onClick={() => props.onSetTagView(tag.id, { edges: !view.edges })}
                  title="Show edges typed with this tag (the 1-cells)"
                >
                  edges
                </button>
                <button
                  className={`facet-btn${view.hide ? " active danger" : ""}`}
                  onClick={() => props.onSetTagView(tag.id, { hide: !view.hide })}
                  title="Hide members and edges typed with this tag"
                >
                  hide
                </button>
                <button
                  className={`index-btn${isIndex ? " active" : ""}`}
                  onClick={() => props.onSetIndex(isIndex ? null : tag.id)}
                  title="Use as the layout index (clusters / roots the tree)"
                  aria-pressed={isIndex}
                >
                  {isIndex ? "◉ index" : "○ index"}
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
