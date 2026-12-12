# Badge

One or two words of state beside an object; the word carries the meaning, the hue supports it.

- Status: `dt-badge-ok` (Verified, Healthy, Encrypted), `dt-badge-warn` (Drift, Stale), `dt-badge-danger` (Leak, Failed, Shared host), `dt-badge-vault` (AAL2, Masked, Step-up). Plain `dt-badge` for neutral states (Idle, Queued).
- Environment: `dt-badge-env` plus `dt-badge-local`, `dt-badge-preview` or `dt-badge-production`, with `dt-badge-plain` to drop the dot. Uppercase via CSS; write the word in sentence case.

Consumer provides: a `<span>` with the state word. Never a badge with colour alone, never more than two badges per row.
