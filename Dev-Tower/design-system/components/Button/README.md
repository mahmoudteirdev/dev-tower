# Button

Triggers an action; the variant says what kind of action it is.

- `dt-btn` (secondary) is the default. `dt-btn-primary` (beacon fill, `on-beacon` text) at most once per view, for the action the screen exists for.
- `dt-btn-vault` marks every action that opens the step-up dialog: reveal values, restore, mint MCP token. Always with the lock icon.
- `dt-btn-danger` only inside a confirmation, never as the first click. `dt-btn-ghost` for Cancel and tertiary actions.
- `dt-btn-sm` (28px) in dense tables; on mobile the hit area is never below `control-touch`.

Consumer provides: a `<button>` with a verb-first, sentence-case label ("Run backup", not "Backup"), an optional 16px icon before the label, and `disabled` while the action is running (label in -ing form: "Scanning…").
