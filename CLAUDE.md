# CLAUDE.md

Project context for Claude. Read this before making changes.

## What this project is

`km` — a personal, self-hosted, single-user visual knowledge / mind-mapping tool. Markdown files in `data/notes/` are nodes, a tag registry in `data/tags.json` is the source of truth for tag identity, and `data/graph.json` holds edges. v1 storage is filesystem-only by design so the user can edit notes outside the app.

## Non-negotiable constraints

- **Docker-only dev.** Never run `pnpm`, `node`, `npm`, `tsc`, `vite`, or similar on the host. Everything goes through `docker compose` — `docker compose up`, `docker compose exec km pnpm <script>`, etc. The host has no Node toolchain available for this project.
- **Base image is `node:26-alpine`.** Latest Node major, Alpine for size. Node 26 does **not** include `corepack`, so pnpm is installed with `npm install -g pnpm@9.12.0` in the Dockerfile.
- **Tags are the unifying primitive; edges live on tags.** Tags are first-class entries in `data/tags.json` and may exist without any edges using them. Every edge's `tag` field must reference an existing tag in the registry. The mental model is a **cell complex**: a node is a 0-cell (vertex), an edge is a 1-cell (lives on a tag), and a tag's _face_ is the 2-cell — the set of all nodes carrying that tag, rendered as a bubbleset hull. Membership (the face) and wiring (the edges) are not different kinds of tags — they're two facets of the same tag at different fidelities. Per-tag view state in the client is `{ hull, edges, hide }` (`TagView`) plus a single global `indexTagId`. Do not reintroduce the old `TagRole` enum.
- **Ports bind to `127.0.0.1` only.** Single-user self-hosted; no auth in v1. Do not expose to `0.0.0.0` on the host.
- **Atomic writes.** All disk mutations in `server/src/store.ts` use the `atomicWrite` helper (write to `.tmp` then `rename`). Preserve this pattern; chokidar watches these files for live reload.

## Layout cheat sheet

```
server/src/
  store.ts            # filesystem store + chokidar watcher + tag-integrity invariants
  frontmatter.ts      # gray-matter wrapper
  routes/{tags,notes,edges,graph}.ts
  index.ts            # Fastify app on 0.0.0.0:4000
web/src/
  App.tsx             # state shell; talks to /api via lib/api.ts and EventSource(/api/events)
  components/
    GraphCanvas.tsx   # Cytoscape host. Plugins: cytoscape-fcose, cytoscape-dagre, cytoscape-bubblesets.
    TagPanel.tsx      # tag list + per-tag facet toggles (hull / edges / hide) + index radio
    ColorPickerPopover.tsx  # opens from the tag swatch in TagPanel
    SidePane.tsx      # react-markdown view + textarea editor
    ContextMenu.tsx
  lib/{api,graph,types}.ts
data/                 # bind-mounted; also editable from outside the container
  tags.json           # tag registry; every tag id used elsewhere must live here
  notes/*.md          # one note per file
  graph.json          # edges referencing tag ids
```

## Common commands (always inside the container)

```sh
docker compose up -d                                   # start
docker compose logs -f km                              # tail
docker compose down                                    # stop

docker compose exec km pnpm lint                       # ESLint
docker compose exec km pnpm format:check               # Prettier --check
docker compose exec km pnpm format                     # Prettier --write
docker compose exec km pnpm -r typecheck               # tsc --noEmit
docker compose exec km pnpm -r test:coverage           # Vitest + v8 coverage
docker compose exec -T km sh -c 'echo y | pnpm install --config.confirmModulesPurge=false'
```

CI runs the same gates plus a docker build and CodeQL.

## Gotchas worth remembering

- **fcose, not cose-bilkent.** `cytoscape-cose-bilkent` is unmaintained and silently fails to register under modern Vite — when no layout runs, nodes stack in a diagonal line. We use `cytoscape-fcose` instead.
- **Tree layout uses dagre or breadthfirst.** With an index tag set, we use `cytoscape-breadthfirst` rooted at the index tag's best candidate(s) — the candidate(s) scoring highest on (bridge degree, total degree). When multiple candidates tie on both, all of them become roots. Without an index, we fall back to `cytoscape-dagre` which infers the hierarchy from edge directionality.
- **breadthfirst `roots` wants a selector string**, not a `string[]`. The TS types lie. Pass `"#a, #b"` and cast.
- **Compound parent for the index tag** is only added in `layoutMode === "force"`. Hierarchical layouts (dagre, breadthfirst) don't play well with compound nodes.
- **Per-tag view state lives in localStorage**, never on disk. Keys: `km.tagViews` (`TagViewMap`), `km.indexTag` (`string | null`), `km.layoutMode`, `km.leftWidth`, `km.rightWidth`, `km.seeded`. There's also a one-shot migrator in `App.tsx` that reads the legacy `km.roles` key and converts it; don't remove the migrator yet.
- **Tag deletion is blocked** if any node or edge references it. The API returns 409 with the offending references in `details`; the UI should surface those.
- **The container shares `node_modules` via named volumes** (`km_root_node_modules`, `km_server_node_modules`, `km_web_node_modules`). Don't add `node_modules` to the bind mount — it would mask these.
- **SSE keepalive every 15s** on `/api/events`. The watcher emits `change` events that the frontend uses to refresh.
- **Grid layout: `min-width: 0` on `<main>` and `.canvas-wrap`** + `overflow: hidden` on `<html>`, `<body>`, `.app`, `<main>`, `.canvas-wrap` — without these, the cytoscape canvas's intrinsic width prevents the 1fr middle column from shrinking and the page widens horizontally during sidebar resize.

## What's intentionally out of scope for v1

Auth/multi-user, full-text search, history/undo, multi-graph workspaces, mobile layout, image export, SQLite migration, production container hardening. Don't add these without explicit ask.

## Release & SLSA

`v*` tag push triggers `release.yml`: build + push to GHCR with `provenance: false` (so the digest is stable), CycloneDX SBOM via anchore/sbom-action, then `slsa-framework/slsa-github-generator/.github/workflows/generator_container_slsa3.yml@v2.0.0` attaches non-falsifiable SLSA L3 provenance signed via OIDC + sigstore. For stricter conformance, pin every third-party action `@v*` to a SHA.
