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

export type TagRole =
  | { kind: "default" }
  | { kind: "index" }
  | { kind: "group"; color: string }
  | { kind: "filter-off" };

export type TagRoleMap = Record<string, TagRole>;
