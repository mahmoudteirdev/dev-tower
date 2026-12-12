# Dev Tower — design bundle

Everything from the Dev Tower design work, in one folder. Exported Dec 9, 2026.

## What's inside

| Folder | What it is | Open with |
| --- | --- | --- |
| `handoff/` | `Developer-handoff-spec` (.md and .docx): layout, tokens, components, security rules, every screen's states, edge cases, motion, accessibility, open items. `DESIGN.md`: the design system rules in one page. | Any text editor, Word, Google Docs |
| `tokens/` | `tokens.css` (dark `:root` + `.theme-light`) and `tokens.json`. Drop into the web app as-is. | Code editor |
| `design-canvas/` | Source of all 106 boards: 24 web screens, 4 sign-in pages, 11 mobile screens, 7 site pages, emails, printables, process steps, light-theme versions. `canvas.json` holds page and board layout. `assets/dev-tower.css` is the shared stylesheet. | Code editor. The boards render inside Claude's design canvas (they need its runtime); to view them, open the canvas link below. |
| `design-system/` | The Dev Tower design system: README, tokens, and 12 component previews (`components/*/preview.html` + `bundle.css`). | Browser for previews, editor for the rest |
| `tools/` | The Python scripts and screen parts used to generate the boards (`build.py` web, `mbuild.py` mobile, `authbuild.py` auth, `site/` marketing pages). | Python 3 |

## Live versions (in your Claude account, folder "Dev Tower")

- Design canvas: https://claude.ai/artifact/Q5vJA7zhGtCmiJRJBVK4KG
- Developer handoff spec: https://claude.ai/artifact/9RRMn3Y3BaBuTtwD8ZtQgq
- Design system: https://claude.ai/artifact/6exC3mGUu5VqVaFm9rdtHe

To get pictures or PDFs of screens, use the canvas's own export (download button on a board or page).

## Board name prefixes

`Web-` app screens · `Auth-` sign-in and recovery · `Mobile-` phone screens · `Site-` marketing site · `Spec-` emails and notification rules · `Doc-` printable PDFs · `Tool-` editor extension and `dt guard` · `Light-` light-theme versions · `Step*`, `IA-`, `Kit-`, `DS-`, `QA-` design process · `Home` the index · `CmdK` the command palette.
