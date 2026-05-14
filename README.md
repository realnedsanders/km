# km

A personal, self-hosted, single-user visual knowledge / mind-mapping tool. Markdown files are nodes; **tags are the unifying primitive** and **edges live on tags** — the same vocabulary drives node membership, edge typing, hulls, and filtering. Storage is filesystem-only, so you can edit notes with any editor outside the app.

## Model (cell-complex framing)

Think of the graph as a cell complex:

| Cell   | km concept      | What you see                                      |
| ------ | --------------- | ------------------------------------------------- |
| 0-cell | **node**        | a markdown file                                   |
| 1-cell | **edge**        | a tagged pairwise link `(source, target, tag, …)` |
| 2-cell | **face / hull** | the set of all nodes carrying a given tag         |

A **tag is a category of nodes**. Every tag has a face (its member set, visualized as a bubbleset hull); some tags additionally wire specific pairs of those members together with edges. Membership and wiring are not different kinds of tags — they're two facets of the same tag at different fidelities.

Per-tag view facets (toggle each independently in the tag panel):

- **hull** — draw the bubbleset hull around members (the face)
- **edges** — show edges typed with this tag (the 1-cells)
- **hide** — filter out members and edges with this tag

Plus a single **index** pick — the tag whose members anchor the current layout (centers the ring, roots the tree, clusters the force graph).

## Highlights

- Markdown files in `data/notes/` are nodes; YAML frontmatter holds tags.
- Tag registry in `data/tags.json` is the source of truth — every edge's `tag` must reference an entry.
- Edges in `data/graph.json` carry `tag`, `weight`, and `directed`.
- Three layouts: **force** (`fcose`), **tree** (`breadthfirst` or `dagre`, rooted at the index tag), **ring** (breadthfirst with concentric circles).
- Interactions: click → side-pane markdown; double-click → re-root with BFS depth; right-click → context menu for rename / add edge / edit / delete.
- Live reload: server-side `chokidar` → SSE → frontend refresh, so external edits to `.md` files show up.

## Quick start (Docker only)

This project runs entirely inside Docker — there is no host Node / pnpm requirement.

```sh
docker compose up --build -d
# open http://127.0.0.1:5173
```

The container exposes:

- `127.0.0.1:5173` — Vite dev server (frontend)
- `127.0.0.1:4000` — Fastify API

Common commands (all run inside the container):

```sh
docker compose logs -f km                              # tail
docker compose exec km pnpm lint                       # ESLint
docker compose exec km pnpm format:check               # Prettier
docker compose exec km pnpm -r typecheck               # tsc --noEmit
docker compose exec km pnpm -r test:coverage           # Vitest + v8 coverage
docker compose down                                    # stop
```

## Tech stack

- **Server** — Node 26 (Alpine), TypeScript, Fastify, gray-matter, chokidar, zod
- **Web** — Vite + React + TypeScript, Cytoscape.js (`fcose`, `bubblesets`), react-markdown
- **Tooling** — pnpm workspaces, ESLint flat config, Prettier, Vitest (v8 coverage)
- **CI/CD** — GitHub Actions: lint / typecheck / test+coverage / build / docker build, CodeQL (JS+TS + Actions), SLSA L3 provenance on release, Dependabot

## Repository layout

```
server/                # Fastify app, filesystem-backed store
  src/
    store.ts           # filesystem store + watcher + tag-integrity rules
    frontmatter.ts     # gray-matter wrapper
    routes/{tags,notes,edges,graph}.ts
web/                   # Vite + React frontend
  src/
    App.tsx            # state + UI shell
    components/
      GraphCanvas.tsx  # Cytoscape host (fcose / dagre / breadthfirst, bubblesets)
      TagPanel.tsx     # tag list + per-tag view facets (hull / edges / hide) + index
      SidePane.tsx     # markdown render + editor
      ContextMenu.tsx
    lib/{api,graph,types}.ts
data/                  # editable from outside the app
  tags.json            # the tag registry
  notes/*.md           # one note per file; frontmatter holds tags
  graph.json           # edges referencing tag ids
.github/workflows/     # ci, release (SLSA L3), codeql
Dockerfile             # node:26-alpine, multi-stage friendly
docker-compose.yml     # binds 127.0.0.1 only; named volumes for node_modules
```

## Data model

A note:

```yaml
---
title: Photosynthesis # optional; defaults to filename
tags: [biology, energy] # ids must exist in tags.json
---
Long-form markdown body…
```

A tag (registry entry):

```jsonc
{ "id": "biology", "label": "Biology", "color": "#98c379" }
```

An edge (graph.json):

```jsonc
{
  "id": "e_0001",
  "source": "photosynthesis",
  "target": "chlorophyll",
  "tag": "contains", // must exist in tags.json
  "weight": 1.5,
  "directed": true,
}
```

**Invariants**

- Notes/edges referencing an unknown tag are rejected (HTTP 400).
- A tag in use by any note or edge cannot be deleted (HTTP 409 + offending refs).
- Deleting a note prunes touching edges.
- Renaming a note rewrites edge endpoints.

## API

| Method                        | Path                    | Notes                                |
| ----------------------------- | ----------------------- | ------------------------------------ |
| `GET`                         | `/api/health`           | liveness                             |
| `GET`                         | `/api/graph`            | `{ nodes, edges, tags }` snapshot    |
| `GET`                         | `/api/events`           | SSE: emits `change` on disk mutation |
| `GET` `POST` `PATCH` `DELETE` | `/api/tags(/:id)`       | tag registry CRUD                    |
| `GET` `POST` `PUT` `DELETE`   | `/api/notes(/:id)`      | note CRUD; validates tag refs        |
| `POST`                        | `/api/notes/:id/rename` | rename id + rewrite edges            |
| `GET` `POST` `PATCH` `DELETE` | `/api/edges(/:id)`      | edge CRUD; validates `tag` ref       |

## Release & SLSA L3

A tag push (`v*`) builds and pushes the image to GHCR, generates a CycloneDX SBOM, then calls `slsa-framework/slsa-github-generator` to produce non-falsifiable SLSA L3 provenance signed via GitHub OIDC + sigstore.

```sh
git tag v0.1.0
git push --tags
```

Verify after the workflow finishes:

```sh
slsa-verifier verify-image \
  ghcr.io/<owner>/km:v0.1.0@sha256:<digest> \
  --source-uri github.com/<owner>/km \
  --source-tag v0.1.0
```

For the strictest SLSA L3 reading, pin every third-party action `@v*` tag to a commit SHA — Dependabot will keep them current.
