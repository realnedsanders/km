export interface Tag {
  id: string;
  label: string;
  color: string;
}

export interface NoteMeta {
  id: string;
  title: string;
  tags: string[];
}

export interface Note extends NoteMeta {
  body: string;
}

export interface Edge {
  id: string;
  source: string;
  target: string;
  tag: string;
  weight: number;
  directed: boolean;
}

export interface GraphPayload {
  nodes: NoteMeta[];
  edges: Edge[];
  tags: Tag[];
}

/**
 * Per-tag view facets — orthogonal toggles mirroring the cell-complex framing:
 *   hull  → render the bubbleset hull around the tag's node-members (the 2-cell / face)
 *   edges → render edges whose `tag` field equals this tag (the 1-cells)
 *   hide  → filter out the tag's members AND its edges from the canvas
 * A separate `indexTagId: string | null` lives alongside the view map and drives layout.
 */
export interface TagView {
  hull: boolean;
  edges: boolean;
  hide: boolean;
}

export type TagViewMap = Record<string, TagView>;

export const DEFAULT_TAG_VIEW: TagView = { hull: false, edges: true, hide: false };

export function tagViewOf(views: TagViewMap, tagId: string): TagView {
  return views[tagId] ?? DEFAULT_TAG_VIEW;
}
