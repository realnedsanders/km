import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { api } from "../lib/api.js";
import type { Note, Tag } from "../lib/types.js";

export interface SidePaneProps {
  noteId: string | null;
  tags: Tag[];
  onChange: () => void;
  onClose: () => void;
}

export function SidePane(props: SidePaneProps) {
  const [note, setNote] = useState<Note | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [tagDraft, setTagDraft] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!props.noteId) {
      setNote(null);
      setEditing(false);
      return;
    }
    let cancelled = false;
    api
      .note(props.noteId)
      .then((n) => {
        if (cancelled) return;
        setNote(n);
        setDraft(n.body);
        setTagDraft(n.tags);
        setEditing(false);
        setErr(null);
      })
      .catch((e: Error) => {
        if (cancelled) return;
        setErr(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [props.noteId]);

  if (!props.noteId) {
    return (
      <aside className="side-pane empty">
        <p>Click a node to open it.</p>
      </aside>
    );
  }

  if (!note) {
    return (
      <aside className="side-pane">
        {err ? <div className="error">{err}</div> : <p>Loading…</p>}
        <button onClick={props.onClose}>close</button>
      </aside>
    );
  }

  async function save() {
    if (!note) return;
    setBusy(true);
    setErr(null);
    try {
      const updated = await api.updateNote(note.id, { body: draft, tags: tagDraft });
      setNote(updated);
      setEditing(false);
      props.onChange();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function toggleTag(tagId: string) {
    setTagDraft((cur) => (cur.includes(tagId) ? cur.filter((t) => t !== tagId) : [...cur, tagId]));
  }

  return (
    <aside className="side-pane">
      <header>
        <h2>{note.title}</h2>
        <div className="actions">
          {!editing && <button onClick={() => setEditing(true)}>edit</button>}
          {editing && (
            <>
              <button onClick={() => void save()} disabled={busy}>
                save
              </button>
              <button
                onClick={() => {
                  setEditing(false);
                  setDraft(note.body);
                  setTagDraft(note.tags);
                }}
                disabled={busy}
              >
                cancel
              </button>
            </>
          )}
          <button onClick={props.onClose}>close</button>
        </div>
      </header>
      <div className="note-tags">
        {props.tags.map((t) => {
          const on = (editing ? tagDraft : note.tags).includes(t.id);
          return (
            <span
              key={t.id}
              className={`pill${on ? " on" : ""}`}
              style={on ? { borderColor: t.color, color: t.color } : undefined}
              onClick={() => editing && toggleTag(t.id)}
              title={editing ? "toggle" : ""}
            >
              {t.label}
            </span>
          );
        })}
      </div>
      {editing ? (
        <textarea
          className="md-edit"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={busy}
        />
      ) : (
        <div className="md-view">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{note.body}</ReactMarkdown>
        </div>
      )}
      {err && <div className="error">{err}</div>}
    </aside>
  );
}
