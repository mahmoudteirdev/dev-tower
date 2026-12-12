# EnvDiff

Side-by-side comparison of one project's keys across environments, compared by hash so no value is shown.

- Columns: KEY, then environments in the order local → preview → production, then `.env.example` (present / missing).
- Cells show a 4-character value fingerprint (`sha·3a91`). Same value: `ink-subtle`. Different: `warn`, row marked with a 2px `warn` inset. Missing: the word "missing" in `danger`, row marked in `danger`.
- The head summarises counts with badges. Revealing a value from a diff goes through SecretField's step-up.

Consumer provides: the key list, per-environment fingerprints (or null), and `.env.example` presence. Sort missing first, then drift, then identical.
