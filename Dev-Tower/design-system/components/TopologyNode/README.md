# TopologyNode

One node of the dependency graph: Project → Hosting → Database → Service, laid out left to right.

- Kind label (PROJECT, HOSTING, DATABASE, SERVICE) with its icon, the name in `code`, then one badge.
- Selected: `beacon` border. A database host reached by more than one project: `danger` border, `danger` 2px edge, "Shared host" badge.
- Edges are straight 1px `line-control`; the canvas is `bg` with a `line` dot grid at `space-4`.
- Provider names are written out ("Neon · ep-quiet-sun"); a 16px provider logo may replace the kind icon.

Consumer provides: the node kind, provider, resource name, state, and edges from the scanner (`package.json`, `.env*`, `prisma/schema.prisma`, `.vercel/project.json`, `wrangler.toml`).
