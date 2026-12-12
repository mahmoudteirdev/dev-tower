# Dev Tower — Developer handoff spec

Dec 9, 2026

## Overview

Dev Tower ships as 24 web screens, 4 sign-in and recovery pages, 11 mobile screens, 7 site pages, a CLI, an editor extension and an MCP server, all built from one token set. This spec tells engineering how each piece looks, moves and behaves, including every state the design shows only as a Tweak.

- **Who uses it:** an indie developer or small studio running 5–15 side projects across Vercel, Cloudflare, Neon, Supabase and Upstash, plus clients who see proof but never secrets.
- **The job:** know what talks to what, catch `.env` drift and leaks, and keep encrypted backups that have been restored at least once.
- **Source of truth:** the canvas "Dev Tower — Product design". Start on its "Start here" page. Every board name below (for example `Web-Team`) is a board on that canvas.
- **Preview states:** states such as "payment failed" or "all seats used" are switches in the canvas Tweaks panel, under "Preview". They are real product states, not design options.
- **Stack assumed:** Next.js + Tailwind v4 on web, Expo + NativeWind on mobile. Token names below map 1:1 to CSS variables (`--beacon`) and to `tokens.ts`.

Where this spec and a board disagree, the board wins for visuals and this spec wins for behaviour.

## Layout

The web app is a sidebar shell with one content column capped at 1320px; it collapses to a top nav strip below 900px. Mobile is a single 390pt column with a 4-item tab bar. Site pages use a centred 1200px wrapper.

| Region | Spec | Tokens |
| --- | --- | --- |
| App shell (`ui-shell`) | Flex row, wraps; min-height 900px | `bg` |
| Sidebar (`ui-side`) | 220px basis, max 240px at ≥900px; brand, workspace switcher (48px tall, 1px `line` border), nav items | `surface`, `line` right border, padding `space-4` / `space-3` |
| Top bar (`ui-top`) | Breadcrumb left, ⌘K search (300×36) and account right | `surface`, padding `space-3` / `space-6` |
| Content (`ui-content`) | Column, gap `space-6`, padding `space-6`, max-width 1320px; settings and flows cap at 1100–1200px | — |
| KPI row (`ui-kpis`) | `repeat(auto-fit, minmax(min(200px,100%),1fr))`, gap `space-4` | `surface`, `radius-md` |
| Two-up (`ui-grid2`) | `repeat(auto-fit, minmax(min(380px,100%),1fr))`, gap `space-6` | — |
| Dialog | 400px wide, max 100%; centred on a 50% black scrim | `surface-raised`, `radius-lg`, `shadow-overlay` |
| Mobile frame | 390×844pt; top area 56pt safe inset + 12pt; body padding 16pt, gap 12pt | `surface` |
| Site wrapper (`s-wrap`) | max-width 1200px, side padding 24px; sections 72px vertical with a `line` top border | `bg` |

### Breakpoints

| Breakpoint | Web app | Site |
| --- | --- | --- |
| ≥1320px | Content stops growing and sits left of centre beside the sidebar | Wrapper centred at 1200px |
| 900–1319px | Grids reflow by `auto-fit`; KPIs drop from 4 to 3 or 2 per row | Three-up cards become two-up |
| <900px | Sidebar becomes a horizontal, scrollable strip; nav items 44px tall; active marker moves to a 3px underline; content padding drops to `space-4` | One column; hero type scales with `clamp()` (36–64px) |
| Mobile app | Fixed 390pt design width; scales to 360–430pt by stretching cards, never by scaling type | — |

The sidebar collapses rather than hides because developers check status on a narrow laptop split-screen; a hamburger would hide the one alert they came for.

## Design tokens used

Bind every colour, size and radius to a token; a hard-coded hex is a bug. Light theme swaps the values under `.theme-light` and changes nothing else. The only hard-coded colours allowed are QR codes (`#14171c` on `#ffffff`), the camera view in pairing, and the lock-screen wallpaper.

### Colour

| Token | Dark | Light | Usage |
| --- | --- | --- | --- |
| `bg` | #0e1013 | #f4f5f7 | App and page background, graph canvas |
| `surface` | #15181d | #ffffff | Panels, cards, sidebar, mobile ground |
| `surface-raised` | #1c2027 | #fbfbfc | Hover rows, dialogs, sheets, meter tracks |
| `surface-sunken` | #0a0b0d | #eceef1 | Code, terminal, masked secret wells |
| `line` | #262b33 | #e1e4e8 | Hairline dividers |
| `line-control` | #5f6874 | #7e8692 | Input and secondary button borders (≥3:1) |
| `ink` | #e8eaed | #14171c | Primary text and icons |
| `ink-muted` | #a3abb6 | #4f5763 | Secondary text, table headers, timestamps |
| `ink-subtle` | #848d99 | #646c79 | Placeholders, the •••• mask, disabled labels |
| `beacon` | #ffa62b | #f29100 | The one primary action per view, active nav marker, chart bars |
| `on-beacon` | #1d1200 | #1d1200 | Text on beacon |
| `beacon-ink` | #ffb547 | #9a4a00 | Links (default for every `a`), production env |
| `beacon-soft` | #2e2210 | #fff1dc | Selected row, selected workspace, current docs page |
| `focus-ring` | #ffa62b | #b35a00 | 2px focus outline |
| `ok` / `ok-soft` | #6cb4ff / #13243a | #1f64c4 / #e6f0fc | Healthy, verified, paid, uptime bars |
| `warn` / `warn-soft` | #f2d04b / #2e2810 | #7d5900 / #fff6d6 | Drift, stale, idle, pending invite, budget line |
| `danger` / `danger-soft` | #ff6b63 / #3a1716 | #c42f28 / #fdeceb | Leak, failure, destructive actions |
| `on-danger` | #1a0504 | #ffffff | Text on danger fill |
| `vault` / `vault-soft` | #b8a4ff / #231d3d | #6447d1 / #f0ecfd | Secrets, step-up, redaction, current step |

### Type

Geist for the interface, Geist Mono for anything machine-shaped: env keys, hosts, hashes, amounts in tables, commands, codes. Mono figures always use `tabular-nums`.

| Token | Family | Size / line (px) | Weight | Tracking | Usage |
| --- | --- | --- | --- | --- | --- |
| `t-display` | Geist | 40 / 44 | 600 | −0.02em | Once per screen at most |
| `t-title` | Geist | 24 / 32 | 600 | −0.01em | Page title |
| `t-heading` | Geist | 18 / 26 | 600 | 0 | Section and dialog titles |
| `t-sub` | Geist | 15 / 22 | 600 | 0 | Row titles, card titles |
| `t-body` | Geist | 14 / 22 | 400 | 0 | Default text |
| `t-sm` | Geist | 13 / 20 | 400 | 0 | Help text, meta |
| `t-label` | Geist | 12 / 16 | 500 | 0.02em | Field labels, column headers, mobile section labels in caps |
| `t-metric` | Geist Mono | 28 / 32 | 500 | −0.02em | KPI numbers |
| `t-code` / `t-codesm` | Geist Mono | 13 / 20 · 12 / 18 | 400 | 0 | Keys, hosts, amounts |
| Site `s-h1` | Geist | clamp(36px, 5vw, 64px) / 1.05 | 600 | −0.03em | Marketing hero only |
| Site `s-h2` | Geist | clamp(26px, 3vw, 36px) / 1.15 | 600 | −0.02em | Marketing sections |

### Space, shape, size

| Token | Value | Usage |
| --- | --- | --- |
| `space-1` … `space-12` | 4, 8, 12, 16, 24, 32, 48px | 4px grid. Panels pad 24, cards 16, table cells 12 horizontal |
| `radius-sm` | 4px | Badges, chips, code |
| `radius-md` | 6px | Buttons, inputs, cards, panels |
| `radius-lg` | 10px | Dialogs, sheets, site cards, email card |
| `radius-full` | 999px | Status dots, avatars, step marks |
| `control-sm` | 28px | Small buttons, dense table actions |
| `control-md` | 36px | Default web controls, tabs |
| `control-touch` | 44px | Every mobile target; tab bar items 48px |
| `shadow-overlay` | 0 12px 32px rgba(0,0,0,.55) + 1px `line` ring | Dialogs, sheets, menus only. Depth elsewhere is a border |

## Components

Fourteen components cover every screen; the board `Step7-Components` shows each in every state. Build these first, then screens are mostly assembly.

| Component | Variants | Props | Notes |
| --- | --- | --- | --- |
| Button `dt-btn` | default, `primary`, `ghost`, `danger`, `vault`; sizes `sm` 28, md 36, `touch` 44 | `variant`, `size`, `icon`, `disabled`, `loading` | One `primary` per view. `vault` = an action that will ask for step-up; it shows a lock icon before the label |
| Icon button `dt-iconbtn` | 28px square; 44px on mobile | `label` (required), `icon` | Always has `aria-label` |
| Badge `dt-badge` | `ok`, `warn`, `danger`, `vault`, `beacon`, `plain`; `env` (local, preview, production) | `tone`, `text`, `dot` | 22px tall, uppercase text only for status and env. Dot hidden on `plain`. Colour never carries meaning alone |
| Alert `dt-alert` | `ok`, `warn`, `danger`, `vault` | `tone`, `title`, `body`, `action?` | Grid: 16px icon · text · optional action. Body text uses `ink` on soft grounds |
| Panel `dt-panel` | with head, without | `title`, `actions?` | Head is 12/16px padding with a `line` bottom border |
| KPI `ui-kpi` | static, link | `label`, `value`, `hint`, `href?` | A link KPI gets hover `surface-raised` and an arrow in its hint |
| Tabs `ui-tabs` | in-page (state), route (links) | `items`, `active` | 36px; active tab has a 2px `beacon` underline. Settings tabs are links with `aria-current="page"` |
| Field `dt-field` + `dt-input` | text, email, numeric, password (paste-only) | `label`, `help?`, `error?` | Label 12px above, help 13px below. Input 36px web, 44px mobile |
| Dialog `dt-dialog` | step-up, confirm, invite | `title`, `body`, `primary`, `cancel` | Step-up head uses `vault-soft` and a lock icon; foot right-aligned, cancel first |
| Steps `dt-steps` | done, current, next | `steps[]`, `current` | Current step: `vault` border on `vault-soft`. Done mark: `ok` check. Used by Recovery Kit, Leak response, Shut down |
| Secret value `dt-secret-value` | masked, revealed (30s) | `key`, `env`, `revealedUntil?` | Masked as •••• in `surface-sunken`. Never animated, never in lists, toasts or logs |
| Terminal `dt-term` | — | text with spans `p`, `d`, `ok`, `warn`, `err`, `v` | Read-only `pre`; colours map to CLI output |
| Meter | usage, uptime bar | `value`, `max`, `label` | `role="meter"` with `aria-valuenow`; turns `warn` at ≥90% |
| Workspace switcher | — | `workspace`, `plan`, `count` | Sits under the brand on every web screen; opens Team settings |

Mobile reuses the same tokens through NativeWind: cards (`ui-card`) are panels with 12px padding; chips are 40px tall segmented tabs.

## Global rules

One rule decides most security interactions: proof to add access or weaken security, one confirm to take access away. Build it once as a guard, not per screen.

### Step-up versus one confirm

| Action | Guard | After |
| --- | --- | --- |
| Reveal a secret value | Step-up (Passkey or 6-digit TOTP) | Shows for 30s with a `vault` countdown, then re-masks |
| Restore a backup, shut down a project, delete the account | Type the object's name, then step-up | Danger button stays disabled until both are done |
| Mint an MCP or CLI token, invite a member, move a project between workspaces | Step-up | Audit log entry |
| Remove a Passkey, regenerate recovery codes, create a Recovery Kit | Step-up | Security email |
| Export with secret values | Step-up | Encrypted with the Recovery Kit key; link valid 24h on that device |
| Revoke a device, a token, a session; remove a member; cancel an invite | One inline confirm ("Keep" / "Remove") | Takes effect now; the affected person gets an email |

One verification authorises one action. Three failed attempts lock step-up for 60s and are audited.

### Delays you can undo

- Account deletion runs 7 days after the request. Devices sign out and tokens stop at once; nothing is erased until day 7.
- Provider deletes in Shut down run 24 hours after scheduling.
- Downgrading a plan takes effect at the next renewal. Nothing is deleted; projects over the limit become read-only.

### Copy rules

- State the fact, then the fix. Verb-first buttons: "Run final backup", "Verify and send invite".
- Buttons that will ask for proof start with "Verify and …" and carry the lock icon.
- No secret values, sign-in links or card numbers in any email, toast, push notification or log line.
- Times: relative under 24h, then `2026-12-08 14:02 UTC`. Money: `$29.00` in tables, `$29` in headlines.

### Preview states (Tweaks)

Each of these is a real state engineering must build; the canvas exposes it as a switch.

| Board | Tweak | State it shows |
| --- | --- | --- |
| `Web-Gate` | Demo wrong code | TOTP rejected, attempts left |
| `Web-BackupRun` | Failure | Failed run with retry plan |
| `Web-MCP` | Pair code expired | Expired QR with regenerate |
| `Web-Account` | Deletion scheduled | 7-day grace with cancel |
| `Web-Team` | All seats used | Seat limit alert, invite limited to client viewers |
| `Web-Billing` | Billing state | Paid up, trial ending (3 days), payment failed |
| `Auth-RecoverEmail` | Stage | Each step of no-codes recovery, including the 72h wait |
| `Mobile-SignIn` | Not enrolled | Account without a Passkey on this phone |
| `Mobile-Pair` | Code expired, no biometrics | Expired pairing, device without Face ID |
| `Mobile-Lock` | Privacy | Lock-screen pushes with or without project names |

## Screen specs

Each screen below lists only what the shared components and global rules do not already cover. Board names match the canvas.

### Security gate and sign-in (`Auth-SignIn`, `Web-Gate`, `Auth-Recover`, `Auth-RecoverEmail`, `Auth-CliApprove`)

| Element | State | Behaviour |
| --- | --- | --- |
| Sign in | Default | Passkey only; no password field exists. "Lost your Passkey or phone?" goes to recovery codes |
| Gate | Below AAL2 | Every route resolves here. Order: Passkey → TOTP → save recovery codes. Sidebar shows but every item is locked |
| TOTP field | Wrong code | 6 cells clear, error text below, attempts left shown; 3 failures lock 60s |
| Recover without codes | Waiting | 72h wait, confirmed through two email addresses, before anyone gets back in |
| CLI approve | Default | Shows the code the terminal printed (e.g. `WXQP-7341`); approve needs Passkey |
| Centred card | All widths | Main is a row flex, card centred horizontally, top-aligned |

### Command Center (`Web-CommandCenter`)

| Element | State | Behaviour |
| --- | --- | --- |
| KPI row | Link KPIs | Each KPI opens its filtered list; hover `surface-raised` |
| Risk radar | Has risks | Danger first, then warn; each row has one action ("Respond" opens Leak response) |
| Coming up | Predictions | Sorted by days left; ≤7 days in `danger`, ≤14 in `warn` |
| Projects | Filtered | Filter chips; "Clear filter" appears only when a filter is on |
| Copilot | Answer | Shows `SECRETS REDACTED` and cites the files it read |

### Project workspace (`Web-Project`)

| Element | State | Behaviour |
| --- | --- | --- |
| Tabs | Env matrix, Runbooks, History | In-page tabs; URL hash keeps the tab on reload |
| Env matrix | Masked | Keys × local, preview, production. Differences marked `DIFFERS`. "Verify to reveal" opens step-up |
| History | Filtered | Every change with who, device and a short fingerprint; never values |
| Header | Default | Re-scan, Export CSV, and "Shut down project…" as a ghost button |

### Backups, restore drill, Recovery Kit (`Web-Backups`, `Web-BackupRun`, `Web-RecoveryKit`)

| Element | State | Behaviour |
| --- | --- | --- |
| Snapshots | Verified / unverified | A snapshot counts as good only after a restore drill matched its row counts |
| Restore drill | Running | Restores into a scratch database, compares row counts, then deletes the scratch copy |
| Run detail | Failed | Names the failing destination and error; next retry time; last good backup stays restorable |
| Storage alert | No kit | "Save your Recovery Kit" alert until the kit is confirmed |
| Recovery Kit | Create | Step-up → 24 words shown once → confirm words 4 and 17 → print or save to a password manager |

### Leak response (`Web-LeakResponse`, `Mobile-Leak`)

| Element | State | Behaviour |
| --- | --- | --- |
| Steps | 5 | Where it went → rotate, update, verify each key → clean up history → close |
| Key row | TODO → ROTATED → CHECKING → DEAD | "Open &lt;provider&gt; ↗", then paste the new value (step-up on web, Face ID on mobile), then we test that the old key is rejected |
| Mark resolved | Disabled | Until every key reads DEAD. Mobile hands history clean-up to the web |
| New value input | Paste-only | `type=password`, no reveal toggle, cleared on close |

### Alerts (`Web-Alerts`, `Mobile-Alerts`)

| Element | State | Behaviour |
| --- | --- | --- |
| Tabs | Upcoming, Active, Resolved, Rules (web only) | Counts in each tab label |
| Upcoming row | Prediction | Days left in mono; links to the screen that fixes it |
| Snooze | Web | 1 day, 7 days; security alerts cannot be snoozed |

### Team and workspaces (`Web-Team`)

| Element | State | Behaviour |
| --- | --- | --- |
| Workspace list | Selected | `beacon` border on `beacon-soft`; `aria-pressed`. Members table follows the selection |
| Invite | Default | Dialog: email + role (Admin, Developer, Client viewer). Send disabled until the email is valid; sending needs step-up |
| Invite | All seats used | Alert with "Add a seat"; Invite button changes to "Invite client viewer" (viewers use no seat) |
| Member row | Remove | Inline "Keep" / "Remove" confirm, no step-up; owner row has no action |
| Pending invite | 7 days | `warn` text with days left; action reads "Cancel invite" |

### Billing (`Web-Billing`)

| Element | State | Behaviour |
| --- | --- | --- |
| Plan | Active, trial, payment due | Badge and renewal line change; banner on top for trial and payment failed |
| Switch to Hobby | Expanded | Inline panel lists what changes on the renewal date; "Keep Studio" closes it |
| Usage meters | ≥90% | Bar turns `warn` |
| Invoices | Trial | Empty state: "No invoices yet. Your first one comes when the trial ends." |
| Card | Any | Shows brand, last 4, expiry only; editing opens the payment provider's page |

### Account (`Web-Account`)

| Element | State | Behaviour |
| --- | --- | --- |
| Export | Without secret values | "Prepare export", no step-up |
| Export | With secret values | Button switches to "Verify and prepare export" (`vault`); preparing → ready alert with a 24h download |
| Delete | Default | Type `delete <name>` and tick the export box, then step-up |
| Delete | Scheduled | Danger alert with the erase date; "Cancel deletion and keep my account" |

### Shut down a project (`Web-Sunset`)

| Element | State | Behaviour |
| --- | --- | --- |
| Review | Per resource | Delete / Keep / Archive radios. Shared resources are locked to Keep with a `warn` reason |
| Final backup | Running → done | Dump, copy files, restore-test; Continue only after the restore matches |
| Revoke keys | Checklist | Dev Tower tokens are revoked automatically and pre-ticked; provider keys are ticked by hand. Continue disabled while any key is alive |
| Delete | Scheduled | Type the project name, then step-up. Deletes run after 24h with a Cancel button |
| Archive | Done | Project moves to Projects → Archived; shutdown report as PDF; restore from the final backup stays possible |

### Costs (`Web-Costs`)

| Element | State | Behaviour |
| --- | --- | --- |
| Monthly bars | 6 months | Current month is projected and hatched; dashed `warn` line at the budget |
| Budget field | Numbers only | Updates the KPI and the budget line live; empty turns the alert off |
| Idle KPI | Has idle spend | Links to Shut down for that project |
| Worth a look | Up to 3 tips | Each tip has one action |

### Mobile Pulse and lock screen (`Mobile-Pulse`, `Mobile-Lock`)

| Element | State | Behaviour |
| --- | --- | --- |
| Alert card | Leak | Primary "Start leak response" (44pt) |
| Coming up | Has items | "All alerts →" opens `Mobile-Alerts` |
| Lock-screen push | Privacy on | No project or key names until Face ID |

### Site pages (`Site-*`)

| Page | Notes |
| --- | --- |
| Landing | Hero uses a live, scaled Command Center (not a screenshot) with `role="img"` and a label. No testimonials until real ones exist |
| Pricing | $0 / $12 / $29 are placeholders until pricing is set. FAQ uses native `details` |
| Security | Can see / can't see lists, the 4-step path of a secret, failure cases |
| Docs | 240px sticky nav + 760px article; current page `beacon-soft` |
| Status | 90 daily bars per service; past incidents newest first |
| Privacy | Draft: legal text and every [BRACKET] must be filled before launch |
| Disclosure | Scope, promises, out of scope, thanks list |

## Edge cases

The board shows the happy path at realistic sizes; these rules cover the rest. When a case is not listed, prefer showing less over guessing a value.

| Case | Rule |
| --- | --- |
| Empty: no projects | Command Center shows one panel: "Run `dt scan ~/code` to map your projects" with a copy button; KPIs read 0, not blank |
| Empty: no alerts | "Nothing needs you right now" plus the time of the last check |
| Empty: no invoices, no members, no history | One muted sentence in the panel saying what will appear and when |
| Loading: first load | Skeleton rows at real row heights (36px web, 44pt mobile) in `surface-raised`; no spinners on whole pages |
| Loading: an action | Button keeps its width, label changes to the -ing form ("Backing up…"), disabled until done |
| Loading: over 10s | Add "Still working. You can leave this page; we'll notify you." Backups, drills, exports and deletes all continue server-side |
| Error: action failed | `danger` alert at the top of the panel: what failed, why if known, and one next step. Never a toast alone |
| Error: provider unreachable | Keep last known data, mark it "as of 14:02", show a `warn` badge on the provider |
| Offline (mobile) | Banner "Offline · showing data from 14:02"; step-up and reveal disabled with that reason |
| Long names | Project, key and host names truncate with an ellipsis in one line; full value in `title` and on focus. Keys never wrap mid-token |
| Long numbers | Money and sizes in mono, right-aligned; up to `$99,999.99` and `999.9 GiB` without truncation |
| Many items | Tables over 50 rows paginate at 50; sidebar workspace list scrolls after 8; badges cap at "99+" |
| One item | Charts with fewer than 2 months show the number, not a one-bar chart |
| Missing data | A dash `—` with a tooltip saying why ("Neon doesn't report cost on the free tier"); never `0` for unknown |
| International text | Layout tolerates +40% label length: buttons grow, tables wrap headers to 2 lines. Arabic and Hebrew mirror the shell with logical CSS properties (`margin-inline-start`); keys, hosts and code stay LTR inside `dir="ltr"` |
| Time zones | Show the viewer's local time with zone on hover; schedules (backups, deletes) state their zone explicitly |
| Slow connection | Reveal timers start when the value arrives, not when it was requested |

## Animation and motion

Motion is short and only confirms what happened: everything runs 120–180ms, ease-out, and turns off entirely under `prefers-reduced-motion: reduce`. Secret values never animate.

| Element | Trigger | Animation | Duration | Easing |
| --- | --- | --- | --- | --- |
| Page content (`ui-content`, mobile body) | Route change | Fade in + rise 6px (`dt-enter`) | 160ms | ease-out |
| Scrim | Dialog opens | Fade 0 → 50% black (`dt-fade`) | 120ms | ease-out |
| Dialog | Opens | Fade + scale 0.97 → 1 (`dt-pop`) | 160ms | ease-out |
| Drawer (Copilot) | Opens | Fade + slide 32px from the right (`dt-drawer`) | 180ms | ease-out |
| Mobile sheet (Face ID, update value) | Opens | Slide up from 100% (`dt-sheet`) | 180ms | ease-out |
| Buttons, nav, tabs, chips, table rows | Hover, press, select | Colour, border and background transition | 120ms | ease-out |
| Disabled → enabled | Condition met | Opacity transition | 160ms | ease-out |
| Reveal countdown | Secret shown | `vault` text counts down 30 → 0 each second; no bar animation | 30s | linear |
| Secret value | Reveal or re-mask | None: swaps instantly | 0 | — |

No motion on close beyond the scrim fade: closing should feel instant. No looping animations anywhere, including loading; skeletons are static.

## Accessibility

Target is WCAG 2.2 AA on web and mobile, in both themes. Every text and control pair in the token table meets 4.5:1 (text) or 3:1 (borders, icons); the `Step11-Accessibility` board holds the checks.

### Focus order

1. Skip link "Skip to content" (first tab stop, visible on focus) → `#main`.
2. Sidebar: workspace switcher, then nav items top to bottom.
3. Top bar: breadcrumb, ⌘K search, account.
4. Content: page title area actions, then panels in reading order (left column before right).
5. Dialogs trap focus, start on the first field (or the primary button if none), and return focus to the control that opened them.

### Roles and labels

| Pattern | Markup |
| --- | --- |
| Settings tabs | `nav aria-label="Settings"` with links; current one `aria-current="page"` |
| In-page tabs | `role="tablist"`, `role="tab"` with `aria-selected`, panels `role="tabpanel"` |
| Choice buttons (role, retention, Delete/Keep) | `role="radiogroup"` with a label; each `role="radio"` with `aria-checked` |
| Workspace cards | Buttons with `aria-pressed` |
| Member, invoice, cost tables | Real `table` or `role="table"` rows and cells; action column has a visually hidden header |
| Usage meters | `role="meter"`, `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, `aria-label` |
| Charts | `role="img"` with an `aria-label` that states every value (e.g. "July $28 … December projected $47") |
| Icon-only buttons | `aria-label` naming the action and object ("Back to Pulse") |
| Badges | Text inside; the dot is decorative |
| Invoice links | "Download invoice PDF for Dec 9, 2026", not "PDF" |

### Keyboard

- ⌘K / Ctrl+K opens the palette anywhere; ↑↓ move, Enter runs, Esc closes.
- Esc closes any dialog or sheet without acting. Enter submits the dialog's primary only when it is enabled.
- Arrow keys move inside tablists and radiogroups; Tab leaves the group.
- The 6-digit code field accepts paste and moves focus cell to cell.

### Screen reader announcements (`aria-live="polite"` unless noted)

- Step-up result: "Verified. You can reveal for 30 seconds."; on failure, `assertive`: "Code didn't match. 2 tries left."
- Reveal ending: "Value hidden again" once, not every second of the countdown.
- Long jobs: "Final backup finished. Row counts match." "Export ready."
- Leak response: "STRIPE_SECRET_KEY: old key rejected."
- Scheduled actions: "Deletion scheduled for December 16. You can cancel until then."

### Mobile

All targets at least 44×44pt. Dynamic Type scales text up to 200% without clipping; the leak and alerts bodies scroll. Face ID prompts always have a typed-code fallback.

## Open items before build

Six decisions are still open; none blocks building the shell, tokens or components.

- [ ] Run the 5-person usability test planned on `Step10-Testing` and fold findings into this spec.
- [ ] Set real prices; the design uses $0 / $12 / $29 and $8 per extra seat.
- [ ] Have a lawyer write the privacy policy; fill every [BRACKET] on `Site-Privacy` (hosting provider, region, email and payment providers, audit-log retention).
- [ ] Publish a PGP key fingerprint for `security@devtower.app`.
- [ ] Decide the offline behaviour of the mobile vault (read-only cache or nothing).
- [ ] Wire Copilot to the AI SDK with redaction before any request leaves.
