// Bundles dt into one file. The banner gives bundled CommonJS packages (the S3 SDK) a `require`.
import { build } from "esbuild";

await build({
  entryPoints: ["src/index.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  outfile: "dist/dt.mjs",
  logLevel: "warning",
  banner: { js: '#!/usr/bin/env node\nimport { createRequire as __dtRequire } from "node:module";\nconst require = __dtRequire(import.meta.url);' },
});
