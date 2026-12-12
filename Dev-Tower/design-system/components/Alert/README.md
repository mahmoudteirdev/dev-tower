# Alert

A finding the developer should act on, stated as fact then fix.

- `dt-alert-danger` for leaks and failures, `dt-alert-warn` for drift and shared hosts, `dt-alert-ok` for a completed verification. Neutral `dt-alert` for information.
- Title: the fact in one line. Body: the objects in `dt-code`, then the fix. One action button at most, `dt-btn-sm`.
- Use `role="alert"` only for danger raised during the session; inline findings are static.

Consumer provides: the icon (`octagon-alert`, `triangle-alert`, `check`), title, body, optional action.
