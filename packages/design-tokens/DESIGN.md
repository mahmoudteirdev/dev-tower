# Dev Tower design

Dev Tower is a control tower for a developer's projects. The look comes from the
flight-strip board in a tower: one strip per flight, cells in fixed places, and a
strip that needs the controller pushed out of line.

## Rules

- **One strip per thing.** A project, a run or a device is one full-width strip
  with its cells in the same places as the strips above and below.
- **What needs you leaves the line.** It shifts left and takes colour. Only what
  can't wait is filled red: a leak, something that has expired. The rest is tinted
  red or yellow. One cell says why, in words. The Command Center puts the worst first.
- **A page opens with a sentence from the data**, such as "1 project needs you".
  No row of number cards.
- **One alert at the top of a page, the worst one.** The rest sit on their own strip.
  A recovery in progress always shows.
- **No box inside a box.** Separate with space, then with ground. Borders are for
  controls.
- **No label above a heading and no description under it.** Text stays when it
  carries a state, a reason, a consequence, an empty state or a field's name.
- **One primary button per page.**
- **Sentence case.** No capitals for labels or states.
- **Motion answers an action**, 120 to 180 ms, and stops with reduced motion.
  Secrets never animate.

## Colour

Each token holds both themes: `light-dark(light, dark)` in `tokens.css`, the same
values in `tokens.ts` for the phone. The theme follows the system unless
`.theme-light` or `.theme-dark` is on `<html>`.

| Token | Light | Dark | Use |
|---|---|---|---|
| bg | `#dfe7e7` | `#17282d` | The board |
| surface | `#f8fafa` | `#20353b` | Strips, panels |
| surface-raised | `#ffffff` | `#2a4249` | Hover, dialogs, drawer |
| surface-sunken | `#d2dcdd` | `#102024` | Code, terminal, masked values |
| line | `#bccacb` | `#38515a` | Rules between rows (decorative) |
| line-control | `#657a80` | `#789097` | Borders of inputs and buttons (3:1 or more) |
| ink | `#13262b` | `#edf3f2` | Text |
| ink-muted | `#42565b` | `#b9c8c8` | Secondary text |
| ink-subtle | `#4d6066` | `#a3b5b7` | Placeholders, disabled |
| accent / on-accent | `#0d566e` / `#ffffff` | `#a5d8e6` / `#0e2127` | The primary button, links |
| accent-soft | `#c5dde4` | `#2b4c57` | Selected, the current step |
| ok / ok-soft | `#1d6638` / `#d3e8d9` | `#8ed6a3` / `#1f4336` | Healthy, passed |
| warn / warn-soft | `#7a5200` / `#f3e3b8` | `#f0cd6a` / `#46411f` | Look at this soon |
| danger / danger-soft | `#b0291c` / `#f6d6d1` | `#ff9d8f` / `#54302f` | Act now, destructive |
| on-danger | `#ffffff` | `#2a0f0b` | Text on a red strip |

- Every text colour is at least 4.5:1 on every ground it's used on.
- There is no purple. A secret or a locked action shows a lock and a word.
- Colour never carries a message alone.

## Public site

- **Night is a place, not a theme.** The home page, Pricing, Security and Status open under the same night sky in both
  themes. What sits below follows the theme.
- **The scene says something.** On Status the beacon's colour is the state. On Security the path is a secret's journey.
  On Pricing the planes are the projects a plan holds.
- **Only the home page moves.** Docs, Privacy and Disclosure are for reading and have no scene.

## Type

Geist for everything in the app. The public site sets its headlines in Archivo, bold
and slightly narrow (88% width). Geist Mono only for what people copy or compare: commands,
env keys, hosts, hashes.

| Size / line | Weight | Use |
|---|---|---|
| 44 to 92 | 700, Archivo | The home page's headline |
| 34 to 68 | 700, Archivo | Other headlines on the public site |
| 32 / 40 (22 / 28 on a phone) | 600 | Page title |
| 22 / 28 | 600 | Dialog titles, key figures |
| 16 / 24 | 600 | Strip names, panel titles |
| 16 / 26 | 400 | Text on the public site |
| 15 / 24 | 400 | Strip cells on screens 1200 px and wider |
| 14 / 22 | 400 | Body |
| 13 / 20 | 400 or 500 | Secondary text, field labels, states, code |

## Shape

- Radius: 2 px for strips and panels, 4 px for controls, 6 px for dialogs.
- Shadow only on what floats: dialogs, the palette, the Copilot drawer.
- Controls are 28, 36 or 44 px high; 44 for touch.
- Icons are Phosphor, 16 px, and only where they add meaning: a lock, a warning,
  an icon-only button. Not beside every item in a list.
