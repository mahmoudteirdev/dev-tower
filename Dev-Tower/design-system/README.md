Dev Tower is the control tower for an indie developer's infrastructure: every project, the hosting it runs on, the databases and services it talks to, its `.env` across environments, and the encrypted backups behind it, on web, mobile, CLI and MCP. The interface is a calm, dense instrument panel. It earns trust by being exact, never loud: secrets stay masked, risky actions ask for proof, and every status says what it means in words.

## Principles

- **Secret by default.** A value is masked (`••••••••`) until a fresh step-up reveals it, and it re-masks on its own. Never render a raw credential in a list, a toast, a log line or a Copilot message.
- **Proof before power.** Revealing `.env` values, restoring a database and minting MCP tokens always pass through the step-up dialog, even inside an AAL2 session. Mark these controls with the `vault` hue and a lock.
- **Words carry status.** Colour supports a label; it never replaces it. Every badge, dot and alert includes the state as text ("Verified", "Drift", "Leak").
- **The graph is the truth.** Present relationships as `Project → Hosting → Database → Service`, in that order, left to right, everywhere: graph, tables, CLI output, MCP responses.

## Content

- Voice: precise, calm, second person ("Your production key differs from preview"). No exclamation marks, no emoji, no "Oops". State the fact, then the fix: "`.env.local` is not in `.gitignore`. Add it before your next commit."
- Sentence case for buttons, headings and menu items ("Run backup", "Restore drill"). Verb first on buttons. Uppercase only for environment and status badges (`label` style).
- Name things exactly as the provider does: Neon, Supabase, Upstash Redis, Vercel, Cloudflare, AWS S3, Google Drive. Security terms are fixed: **Passkey**, **2FA**, **TOTP**, **recovery codes**, **AAL2**, **step-up**. Never "secure login" or "extra security".
- Set everything a developer might copy in `code`: env keys, hostnames, file paths, commands (`dt scan`), hashes. Truncate hashes in the middle (`sha256:9f2c…e41a`) and offer copy.
- Times are relative within 24 hours ("4 min ago") and absolute after (`2026-12-08 14:02 UTC`). Sizes use binary units (`1.4 GiB`).
- Destructive confirmations repeat the object's name: "Restore `acme-prod` from the 14:02 backup? This replaces the current data."
- Copilot speaks in the same voice, cites the file or job it read, and shows redactions as chips, for example `[REDACTED:DATABASE_URL]`.

## Colour

- The UI is neutral-first. `bg` behind everything, panels on `surface`, hover and dialogs on `surface-raised`, code and secrets in `surface-sunken`. Divide with `line`; bound inputs with `line-control`.
- Text is `ink`, secondary `ink-muted`, placeholders and the mask `ink-subtle`. All three read at ≥4.5:1 on every ground in both themes.
- `beacon` is the one brand hue. Use it as a fill for the single primary action per view and for the active marker, with `on-beacon` text. For text and links in that hue use `beacon-ink`.
- Status hues: `ok` (healthy, verified; blue, so it never depends on hue against `danger`), `warn` (drift, stale), `danger` (leaks, failures, destructive), `vault` (secret, gated, step-up). Each has a `-soft` tint for its badge or alert ground; text on the tint uses the status hue or `ink`.
- Environments use `env-local`, `env-preview`, `env-production` and always print the environment's name.
- Dark is the first theme and the default; Light mirrors every token. Never hard-code a hex: bind to the token so both themes hold.

## Type

- Geist for the interface, Geist Mono for anything machine-shaped (both on Google Fonts; load `Geist:wght@400;500;600` and `Geist+Mono:wght@400;500`).
- `title` names the page's object, `heading` names a panel, `body` is the default, `body-sm` for tables and metadata, `label` for badges and column headers.
- `metric` (mono, tabular) for health counts and the mobile pulse. `code` and `code-sm` for keys, paths, hashes and terminal output.
- `display` appears at most once per screen, in empty states and marketing only.

## Space, shape, depth

- A 4px grid: `space-1` through `space-12`. Panels pad `space-6`, cards `space-4`, table cells `space-3` horizontally.
- Controls are `control-md` (36px) on web, `control-sm` (28px) in dense tables, and never below `control-touch` (44px) on mobile.
- `radius-md` for buttons, inputs, cards and graph nodes; `radius-sm` for badges and chips; `radius-lg` for dialogs and mobile sheets; `radius-full` for status dots only.
- Depth is borders, not shadows. Only overlays (dialogs, popovers, menus) take `shadow-overlay`.

## States and focus

- Keyboard focus: a 2px solid `focus-ring` outline at 2px offset, on every interactive element, both themes.
- Hover raises a row to `surface-raised`; selected rows use `beacon-soft`. Disabled controls drop to `ink-subtle` text and keep their border.
- Loading uses a skeleton in `surface-raised`; never spin over a secret.
- Motion is short and functional (120–180ms ease-out for reveals and sheets). Respect reduced motion. The masked value never animates into view letter by letter.

## Iconography

- Lucide icons, 16px in tables and buttons, 20px in navigation, 1.5px stroke, drawn in `currentColor` to inherit the text token.
- Fixed meanings: `lock`/`key-round` = vault and step-up, `fingerprint` = Passkey, `shield-check` = AAL2 verified, `database` = a database, `server` = hosting, `git-branch` = environment, `archive` = backup, `triangle-alert` = warn, `octagon-alert` = danger, `sparkles` is not used (Copilot uses `bot`).
- Provider logos (Neon, Supabase, Vercel…) appear only at 16px inside graph nodes and source lists, from the provider's official assets. This system holds no Dev Tower logo yet: set the name in Geist 600 until one exists.

## Platforms

- **Web** is the full instrument panel: topology graph, vault, diff, backups, Copilot.
- **Mobile (Expo)** shows the health pulse (`metric`), alerts, biometric vault unlock, remote backup and Copilot chat. Same tokens; touch targets ≥ `control-touch`; sheets use `radius-lg`.
- **CLI (`dt`)** maps tokens to ANSI: `ok` → blue, `warn` → yellow, `danger` → red, `vault` → magenta, `beacon` → bright yellow for the prompt marker, `ink-muted` → dim. Same status words as the UI; masked values print as `••••••••`.
- **MCP** responses follow the graph order and never include values, only keys, hosts and statuses.

## Components

`Button`, `Badge`, `Alert`, `SecretField`, `EnvDiff`, `SecurityGate`, `StepUpDialog`, `TopologyNode`, `BackupRun`, `CopilotMessage`, `Terminal`. They are CSS classes prefixed `dt-` in `components/bundle.css` (no JavaScript bundle); each folder's README says what markup and data the consumer provides.
