# CopilotMessage

A turn in the AI Copilot chat, with every credential replaced by a redaction chip before it reaches the model.

- User turns on `surface-raised`, right-aligned; Copilot turns on `surface` with a "Copilot · <provider>" line (Claude, Gemini, OpenAI — the user's own key).
- Redactions render as `dt-redact` chips naming the key (`REDACTED:DATABASE_URL`), never the value. The footer counts redactions and lists what was read.
- Same voice as the product: fact, cause, fix. No sparkles, no emoji.

Consumer provides: role, provider, the message text with redaction spans already applied by the Secret Redactor, the redaction count and sources.
