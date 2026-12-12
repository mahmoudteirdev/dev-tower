# Dev Tower — DESIGN.md

The control tower for an indie developer’s infrastructure: projects, hosting, databases, services, `.env` across environments and encrypted backups, on web, mobile, CLI and MCP. A calm, dense instrument panel that earns trust by being exact, never loud.

## 1. Theme and atmosphere

- Dark first (default), light mirrors every token. Never hard-code a hex; bind to a token.
- Neutral surfaces, 1px hairline borders, no decorative clutter. Depth is borders; only overlays (dialogs, popovers, menus, sheets) cast `shadow-overlay`.
- One brand hue, `beacon`, used as a fill for the single primary action per view and the active marker.
- Colour supports a word; it never replaces it. Every badge, dot and alert carries its state as text.

## 2. Semantic colour palette

| Token | CSS variable | Dark | Light | Usage (web and mobile) |
|---|---|---|---|---|
| bg | `--color-bg` | `#0e1013` | `#f4f5f7` | App background, graph canvas |
| surface | `--color-surface` | `#15181d` | `#ffffff` | Panels, cards, mobile screen ground |
| surface-raised | `--color-surface-raised` | `#1c2027` | `#fbfbfc` | Hover rows, dialogs, sheets, Copilot composer |
| surface-sunken | `--color-surface-sunken` | `#0a0b0d` | `#eceef1` | Code, terminal, masked secret wells |
| line | `--color-line` | `#262b33` | `#e1e4e8` | Hairline dividers (decorative only) |
| line-control | `--color-line-control` | `#5f6874` | `#7e8692` | Input and secondary button borders (≥3:1) |
| ink | `--color-ink` | `#e8eaed` | `#14171c` | Primary text and icons |
| ink-muted | `--color-ink-muted` | `#a3abb6` | `#4f5763` | Secondary text, table headers, timestamps |
| ink-subtle | `--color-ink-subtle` | `#848d99` | `#646c79` | Placeholders, the •••• mask, disabled labels |
| beacon | `--color-beacon` | `#ffa62b` | `#f29100` | Primary action fill, active nav marker |
| on-beacon | `--color-on-beacon` | `#1d1200` | `#1d1200` | Text on beacon |
| beacon-ink | `--color-beacon-ink` | `#ffb547` | `#9a4a00` | Links, beacon-hued text, production env |
| beacon-soft | `--color-beacon-soft` | `#2e2210` | `#fff1dc` | Selected row, current project |
| focus-ring | `--color-focus-ring` | `#ffa62b` | `#b35a00` | 2px focus outline, 2px offset |
| ok | `--color-ok` | `#6cb4ff` | `#1f64c4` | Healthy, verified, aal2-verified, preview env |
| ok-soft | `--color-ok-soft` | `#13243a` | `#e6f0fc` | OK badge/alert ground |
| warn | `--color-warn` | `#f2d04b` | `#7d5900` | Drift, stale backup |
| warn-soft | `--color-warn-soft` | `#2e2810` | `#fff6d6` | Warn badge/alert ground |
| danger | `--color-danger` | `#ff6b63` | `#c42f28` | Leak, failure, shared host, destructive |
| danger-soft | `--color-danger-soft` | `#3a1716` | `#fdeceb` | Danger badge/alert ground |
| on-danger | `--color-on-danger` | `#1a0504` | `#ffffff` | Text on danger fill |
| vault | `--color-vault` | `#b8a4ff` | `#6447d1` | Secret, gate-locked, secret-redacted, step-up |
| vault-soft | `--color-vault-soft` | `#231d3d` | `#f0ecfd` | Step-up header, redaction chips |
| env-local / env-preview / env-production | `--color-env-*` | = ink-muted / ok / beacon-ink | same | Environment markers, always printed with the environment name |

### Trust states

| State | Token | Shown as |
|---|---|---|
| aal2-verified | `ok` | `AAL2` badge with shield-check |
| gate-locked | `vault` | `LOCKED` badge, lock icon, vault-bordered step |
| secret-redacted | `vault` | `[REDACTED:KEY]` chip, `SECRETS REDACTED` badge |
| healthy | `ok` | `HEALTHY` / `VERIFIED` |
| warning | `warn` | `DRIFT` / `STALE` / `DIFFERS` |
| critical | `danger` | `LEAK` / `FAILED` / `SHARED` |

### Entities

Entities (App, Neon/Postgres, Upstash/Redis, Vercel, Cloudflare, S3/Google Drive, AI, MCP) are told apart by **icon and label**, not by colour: `folder` app, `server` hosting, `database` database, `archive` backup target, `bot` Copilot, `plug` MCP. Provider logos appear only at 16px inside graph nodes and source lists, from official assets.

## 3. Typography

Geist for the interface, Geist Mono for anything machine-shaped (env keys, hosts, hashes, latencies, commands, 6-digit codes). Mono figures are always `tabular-nums`.

| Style | Family | Size / line (px) | Web (rem) | Weight | Tracking |
|---|---|---|---|---|---|
| display | Geist | 40 / 44 | 2.5 / 2.75 | 600 | -0.02em |
| title | Geist | 24 / 32 | 1.5 / 2 | 600 | -0.01em |
| heading | Geist | 18 / 26 | 1.125 / 1.625 | 600 | 0 |
| subheading | Geist | 15 / 22 | 0.9375 / 1.375 | 600 | 0 |
| body | Geist | 14 / 22 | 0.875 / 1.375 | 400 | 0 |
| body-sm | Geist | 13 / 20 | 0.8125 / 1.25 | 400 | 0 |
| label | Geist | 12 / 16 | 0.75 / 1 | 500 | 0.02em |
| metric | Geist Mono | 28 / 32 | 1.75 / 2 | 500 | -0.02em |
| code | Geist Mono | 13 / 20 | 0.8125 / 1.25 | 400 | 0 |
| code-sm | Geist Mono | 12 / 18 | 0.75 / 1.125 | 400 | 0 |

`display` appears at most once per screen. Uppercase only for environment and status badges. Sentence case everywhere else.

## 4. Space, shape and density

- 4px grid: `space-1` 4px, `space-2` 8px, `space-3` 12px, `space-4` 16px, `space-6` 24px, `space-8` 32px, `space-12` 48px.
- Panels pad 24, cards 16, table cells 12 horizontal.
- Radius: `sm` 4 (badges, chips), `md` 6 (buttons, inputs, cards, nodes), `lg` 10 (dialogs, sheets), `full` (status dots only).
- **Web:** controls `control-md` 36px; dense tables `control-sm` 28px (the 34–38px compact range in practice).
- **Mobile:** every target ≥ `control-touch` 44px; tab bar items 48px tall; OTP cells 48×52.
- Focus: 2px solid `focus-ring` outline at 2px offset on every interactive element.
- Motion: 120–180ms ease-out for reveals and sheets; respect reduced motion.

## 5. Security UI patterns

1. **Masked by default.** Values render as `••••••••` in `surface-sunken`. A reveal requires a fresh step-up, shows a `vault` countdown, and re-masks after 30s. Values never animate in letter by letter, never appear in lists, toasts, logs or Copilot.
2. **Mandatory gate.** Below AAL2 every route resolves to `/onboarding/security`: Passkey → TOTP → recovery codes. Navigation is visible but locked. Mobile pairing, `dt login` and MCP token minting hard-reject.
3. **Step-up dialog.** `vault-soft` header with lock, names the action and the object, offers Passkey or 6-digit TOTP. One verification authorises one action. 3 failures lock for 60s and are audited.
4. **Redaction indicator.** Every Copilot and MCP surface shows `SECRETS REDACTED` (`0 SECRETS SENT` on answers) and cites the file or job it read.
5. **Destructive confirm.** Repeats the object’s name (“Restore `acme-prod` from the 14:02 backup? This replaces the current data.”), requires typing the project name, then step-up. The danger button stays disabled until both.
6. **Clipboard on mobile.** Copy places the value on the clipboard without displaying it and clears it after 30s, with a visible countdown.
7. **Proof to add, not to remove.** Step-up guards anything that adds access or weakens security (reveal, restore, mint a token, remove a Passkey, regenerate codes). Taking access away (revoke a device, a token, a session) stays one confirm, followed by an email, so a lost phone can be cut off without it.

## 6. Voice

Precise, calm, second person. State the fact, then the fix. No exclamation marks, no emoji. Verb-first buttons (“Run backup”, “Start restore drill”). Relative time under 24h, then `2026-12-08 14:02 UTC`. Binary units (`1.4 GiB`). Truncate hashes in the middle (`sha256:9f2c…e41a`) and offer copy.

## 7. Platforms

- **Web:** Next.js + Tailwind v4 — `tokens.css`.
- **Mobile:** Expo + NativeWind — `tokens.ts`.
- **CLI `dt`:** ok → blue, warn → yellow, danger → red, vault → magenta, beacon → bright yellow prompt marker, ink-muted → dim. Masked values print as `••••••••`.
- **MCP:** responses follow Project → Hosting → Database → Service and never include values.

## 8. Screens

Web (24): sign in / create account, recover with a code, recover without codes, security gate, first run, CLI approval, Command Center + Copilot, all projects, project workspace (with History tab), dependency graph, backup & recovery, backup run detail, Recovery Kit, leak response, alerts (upcoming / active / resolved / rules), MCP hub & security, storage settings, AI settings, account (export + delete), team & client workspaces, billing, costs, shut down a project, error pages.
Mobile (11): sign in, QR pairing, Pulse, incident detail, projects, vault, AI assistant, settings, lock-screen notifications, leak response, alerts (+ notification rules spec).
Marketing site: landing, pricing (suggested prices, set before launch), "How we protect your data", docs quickstart, status, privacy (draft: needs legal text, fill every [BRACKET]), vulnerability disclosure.
Light theme: every screen has a Light-* board on the "Light theme" page. Brand: logo mark, lockups, app icons.
Email templates: 8 transactional + weekly digest (light theme; no secret values or sign-in links in email).
Dev tools: VS Code / Cursor extension, `dt guard` pre-commit. Printables: Recovery Kit and client proof report (Letter PDF).
Shared component: ⌘K command palette (projects, env keys, hosts, actions; arrow keys, Enter, Esc).

## 9. Responsive and accessibility

- Breakpoints: phone 390 (sidebar becomes a scrolling top bar, grids single-column), tablet 768 (44 px top nav), desktop 1440 (240 sidebar, content max 1320).
- WCAG 2.1 AA: all text pairs ≥ 4.5:1, controls ≥ 3:1, no text under 12 px, mobile targets ≥ 44 px, skip link, visible focus, reduced motion respected.
- Build requirements: dialogs move and trap focus, close on Esc and return focus; arrow keys in tabs and chip groups; polite live region for copied / verified / re-masked.

## 10. Open items

- (Decided) Revoking a device needs no step-up: proof is required to add access or weaken security, never to take access away. Every revoke sends an email.
- Account deletion: typed confirm + step-up, 7-day grace with cancel link; devices and tokens revoked at once; the user's own S3/Drive backups are never deleted.
- Data export: map and key names always; secret values only after step-up, encrypted with the Recovery Kit key; link valid 24 h.
- Roles: Owner, Admin, Developer, Client viewer (no seat, never sees key names). Adding a member needs step-up; removing is one click + email.
- Project shutdown: shared resources are always kept; final backup is restore-tested; provider deletes run after a 24 h cancel window.
- Costs are estimates from provider APIs; the provider invoice is the source of truth.
- Links default to `--beacon-ink` (added to the shared stylesheet).
- Set real prices before launch (design uses $0 / $12 / $29).
- Wire Copilot send to the AI SDK.
- Run the 5-person usability round from Step 10 and log results.
