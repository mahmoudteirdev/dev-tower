# Terminal

How `dt` output and command snippets look in the web app, docs and onboarding.

- `surface-sunken` well, `code` style, no window chrome. Prompt `❯` in `beacon-ink`; dim notes in `ink-muted`.
- Status glyphs mirror the UI and ANSI mapping: ✓ `ok` (blue), ! `warn` (yellow), ✗ `danger` (red), masked values in `vault` (magenta).
- Lines follow graph order: project, hosting → databases and services. Values are never printed; keys may be.
- End a run with a one-line summary and the next command to run.

Consumer provides: preformatted text with spans `.p`, `.d`, `.ok`, `.warn`, `.err`, `.v`.
