# SecretField

One `.env` key and its encrypted value, masked until a step-up reveals it.

- Masked: twelve `•` in `ink-subtle` on `surface-sunken`, whatever the real length (length leaks information).
- Revealed: the value in `ink`, plus `dt-secret-timer` counting down to re-mask (default 30 s). Reveal and copy both open the step-up dialog unless a step-up happened within its window.
- Copy never shows the value; it confirms "Copied DATABASE_URL" and clears the clipboard after 30 s.

Consumer provides: the key, the masked or revealed value, the remaining reveal time, and handlers for reveal, hide and copy. Rows sit in a `dt-panel` whose head names project · environment.
