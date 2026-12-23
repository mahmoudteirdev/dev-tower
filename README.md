<p align="center">
  <img src="docs/readme/header.svg" alt="Dev Tower: one place to see every project you run, its databases, secrets, costs and backups" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/mahmoudteirdev/dev-tower"><img src="https://img.shields.io/badge/GitHub-mahmoudteirdev%2Fdev--tower-181717?style=flat-square&logo=github" alt="GitHub repository" /></a>
  <a href="https://dev-tower.vercel.app"><img src="https://img.shields.io/badge/Live-dev--tower.vercel.app-000000?style=flat-square&logo=vercel" alt="Live site on Vercel" /></a>
  <img src="https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=next.js" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/Expo-58-17282D?style=flat-square&logo=expo" alt="Expo SDK 58" />
  <img src="https://img.shields.io/badge/PostgreSQL-Neon%20%2B%20Prisma-336791?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL on Neon with Prisma" />
</p>

## Table of Contents

- [About The Project 👨‍💻](#about-the-project-%E2%80%8D)
- [Visual Preview 📸](#visual-preview-)
- [System Architecture 🗺️](#system-architecture-%EF%B8%8F)
- [Tools & Tech Stack 🧰](#tools--tech-stack-)
- [Routes & Modules 🧭](#routes--modules-)
- [Getting Started 🚀](#getting-started-)
- [Security & Testing 🔐](#security--testing-)
- [Documentation 📄](#documentation-)
- [GitHub Stats & License 📈](#github-stats--license-)

---

## About The Project 👨‍💻

```yaml
project:
  name: Dev Tower
  author: Mahmoud Teir
  github: https://github.com/mahmoudteirdev/dev-tower
  live_url: https://dev-tower.vercel.app
  purpose: >
    A control tower for developers with more side projects than they can remember.
    It shows which project uses which database, which secret leaked, what each
    project costs, and whether its last backup can really be restored.

architecture:
  web: Next.js 16 (App Router), React 19, Tailwind CSS 4
  mobile: Expo SDK 58, React Native, NativeWind
  database: Neon PostgreSQL with Prisma 7
  auth: Better Auth (Passkey and 2FA, both required)
  email: Resend
  hosting: Vercel, with pg_dump and pg_restore shipped in the functions that need them

key_capabilities:
  - dt scan maps every project in a folder and sends its env values to an encrypted vault
  - dt guard is a pre-commit hook that blocks env files and known secrets
  - Backups are encrypted before upload to S3, S3-compatible storage or Google Drive
  - A restore drill loads a backup into a scratch database and compares row counts
  - A 24-word Recovery Kit opens your backups without Dev Tower's servers
  - Leak response walks you through rotating a key and checks that the old one is dead
  - A Copilot and an MCP server answer questions without ever seeing a secret value
```

---

## Visual Preview 📸

| Home page | Overview |
| :---: | :---: |
| <img src="docs/screenshots/home-hero.png" alt="Home page: a control tower at night with projects shown as planes" width="100%" /> | <img src="docs/screenshots/command-center.png" alt="Overview: the projects that need attention come first, each with its reason" width="100%" /> |
| **Backups** | **Graph** |
| <img src="docs/screenshots/backups.png" alt="Backups: snapshots with their copies, checksums and drill results" width="100%" /> | <img src="docs/screenshots/graph.png" alt="Graph: two projects that share one database" width="100%" /> |

<p align="center">
  <img src="docs/screenshots/mobile-home.png" alt="The home page on a phone" width="260" />
</p>

The projects in these pictures are examples.

---

## System Architecture 🗺️

```mermaid
flowchart LR
  Browser["Browser"] --> Web["Next.js app and API"]
  Phone["Expo phone app"] --> Web
  CLI["dt CLI"] --> Web
  Agent["AI agent"] --> MCP["MCP server"] --> Web
  Web --> DB[("App database on Neon")]
  Web --> Mail["Resend"]
  Web --> Model["Your AI provider"]
  Web -->|"signed request"| Worker["Backup function"]
  Worker -->|"pg_dump"| Yours[("Your database")]
  Worker -->|"drill"| Scratch[("Scratch database")]
  Worker -->|"encrypted file"| Storage["S3 or Google Drive"]
```

The [technical design](docs/TECHNICAL_DESIGN.md) covers the backup flow, the vault and the database schema.

```text
apps/
  web/            Site, app and API (Next.js)
  mobile/         Phone app (Expo)
packages/
  core/           Vault encryption, redaction, project scanner, sign-in gate
  backup/         Backup encryption, Recovery Kit, S3 and Google Drive drivers
  ai/             Copilot prompts and providers
  cli/            The dt command
  mcp/            MCP server over stdio
  design-tokens/  Colours, type and design rules
docs/             Deployment, technical design and pictures
```

---

## Tools & Tech Stack 🧰

<p>
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/nextjs/nextjs-original.svg" height="34" alt="Next.js" title="Next.js" />&nbsp;&nbsp;
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/react/react-original.svg" height="34" alt="React" title="React" />&nbsp;&nbsp;
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/typescript/typescript-original.svg" height="34" alt="TypeScript" title="TypeScript" />&nbsp;&nbsp;
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/tailwindcss/tailwindcss-original.svg" height="34" alt="Tailwind CSS" title="Tailwind CSS" />&nbsp;&nbsp;
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/postgresql/postgresql-original.svg" height="34" alt="PostgreSQL" title="PostgreSQL" />&nbsp;&nbsp;
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/prisma/prisma-original.svg" height="34" alt="Prisma" title="Prisma" />&nbsp;&nbsp;
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/nodejs/nodejs-original.svg" height="34" alt="Node.js" title="Node.js" />&nbsp;&nbsp;
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/pnpm/pnpm-original.svg" height="34" alt="pnpm" title="pnpm" />&nbsp;&nbsp;
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/vitest/vitest-original.svg" height="34" alt="Vitest" title="Vitest" />
</p>

<p>
  <img src="https://img.shields.io/badge/Better_Auth-000000?style=flat-square" alt="Better Auth" />
  <img src="https://img.shields.io/badge/Neon-00E599?style=flat-square&logo=neon&logoColor=black" alt="Neon" />
  <img src="https://img.shields.io/badge/Vercel-000000?style=flat-square&logo=vercel&logoColor=white" alt="Vercel" />
  <img src="https://img.shields.io/badge/Resend-000000?style=flat-square&logo=resend&logoColor=white" alt="Resend" />
  <img src="https://img.shields.io/badge/Vercel_AI_SDK-000000?style=flat-square" alt="Vercel AI SDK" />
  <img src="https://img.shields.io/badge/Model_Context_Protocol-000000?style=flat-square&logo=modelcontextprotocol&logoColor=white" alt="Model Context Protocol" />
</p>

---

## Routes & Modules 🧭

| Route or module | Purpose | Access |
|---|---|---|
| `/product`, `/pricing`, `/security`, `/privacy`, `/status` | Public site | Public |
| `/docs` | Quickstart, CLI commands, MCP, Recovery Kit | Public |
| `/sign-in`, `/recover` | Sign in, or recover an account | Public |
| `/` | What needs you now, worst first | Authenticated |
| `/projects/[slug]` | Env vault, differences between environments, history | Authenticated, by role |
| `/projects/[slug]/leak-response`, `/shut-down` | Rotate a leaked key, retire a project | Authenticated, by role |
| `/graph` | Which project uses which host, database and service | Authenticated |
| `/backups` | Run, drill and restore backups, make a Recovery Kit | Authenticated, by role |
| `/costs`, `/alerts` | Monthly costs and what expires soon | Authenticated |
| `/mcp` | Tokens for AI agents and their audit log | Authenticated |
| `/settings/*` | Account, security, storage, team, AI keys, plan | Authenticated, by role |
| `/api/mobile/*` | Phone app API | Paired phone |
| `dt` | `login`, `scan`, `guard`, `restore`, `export open`, `leak scan` | CLI token |
| `packages/mcp` | `topology_get`, `db_links`, `env_diff`, `backup_status`, all read-only | Scoped MCP token |

---

## Getting Started 🚀

### 1. Prerequisites

- **Node.js** 22.18 or later, and **pnpm** 11
- **PostgreSQL**: a [Neon](https://neon.com) project, or any PostgreSQL server for migrations
- **PostgreSQL 18 client tools** (`pg_dump` and `pg_restore`), only to run backups
- A browser that can use a Passkey

### 2. Clone & Install

```bash
git clone https://github.com/mahmoudteirdev/dev-tower.git
cd dev-tower
pnpm install
```

### 3. Environment Variables

```bash
cp .env.example apps/web/.env
```

Then fill in `apps/web/.env`. Git ignores it. These four are needed to start; [`.env.example`](.env.example) explains the rest.

| Variable | What it is |
|---|---|
| `DATABASE_URL` | Neon's pooled address |
| `DIRECT_URL` | The direct address, used for migrations |
| `BETTER_AUTH_SECRET` | A long random string |
| `VAULT_MASTER_KEY` | A different long random string. Without it, no stored secret can be read again |

Make each random string with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Without `RESEND_API_KEY`, sign-up codes are printed in the server log.

### 4. Database Setup

```bash
pnpm --filter @dev-tower/web exec prisma migrate deploy
```

### 5. Run & Verify

```bash
pnpm dev          # http://localhost:3000
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

### 6. CLI, phone app and MCP server

None of these is published yet, so run them from the clone.

```bash
pnpm --filter @dev-tower/cli build
node packages/cli/dist/dt.mjs login --api http://localhost:3000
node packages/cli/dist/dt.mjs scan ~/code --dry-run

pnpm dev:mobile   # Expo
```

To connect an AI agent, follow [the MCP guide](https://dev-tower.vercel.app/docs/mcp). To put it online, follow the [deployment guide](docs/DEPLOY.md).

---

## Security & Testing 🔐

- **Sign-in:** every account needs a Passkey and 2FA before it can open the app. Revealing a secret, restoring a database or creating a token asks again.
- **Vault:** each value is encrypted with AES-256-GCM and its own salt. The key stays on the server, outside the database, so the server can decrypt; a stolen database alone can't.
- **AI and MCP:** they get key names and structure. Known secret values are removed before a prompt leaves, and every MCP call is written to an audit log.
- **Roles:** each API route checks the person's role in the workspace. Client viewers never see key names or values.
- **Storage addresses:** an S3 address that points to a private network is refused when the connection is made.
- **Limits:** sign-in codes and recovery attempts are limited, and the counters are shared by every server.
- **Tests:** 40 unit tests cover the vault, the scanner, redaction, the sign-in gate, backup encryption, `dt guard` and `dt leak scan`. The web app has no automated tests of its own yet.

**Not built yet:** backups on a schedule, payments, and published builds of the CLI, the MCP server and the phone app.

---

## Documentation 📄

- [Technical design](docs/TECHNICAL_DESIGN.md)
- [Design system](packages/design-tokens/DESIGN.md)
- [Deployment](docs/DEPLOY.md)
- [User docs](https://dev-tower.vercel.app/docs)

---

## GitHub Stats & License 📈

<p align="center">
  <img src="https://github-readme-stats.vercel.app/api?username=mahmoudteirdev&show_icons=true&hide_border=true&bg_color=17282D&title_color=F0CD6A&icon_color=A5D8E6&text_color=EDF3F2" alt="Mahmoud Teir's GitHub stats" />
</p>

No license has been chosen yet, so all rights are reserved. Built by **Mahmoud Teir** ([mahmoudteirdev](https://github.com/mahmoudteirdev)).
