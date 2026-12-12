# Design System: Dev Tower
**Platforms:** Web (`Next.js + Tailwind v4`) & Mobile (`Expo + NativeWind`)

## 1. Visual Theme & Atmosphere
Precision-engineered Developer Control Tower inspired by Linear, Vercel, and Raycast. High-contrast obsidian surfaces, razor-thin 1px hairline borders, zero decorative clutter, and unambiguous security state signaling (AAL2 Passkey + 2FA protection, redacted AI context, and encrypted backup health).

## 2. Color Palette & Roles

### Surfaces & Borders (Dark-First)
- **Obsidian Canvas (`#090B0F`, `--color-bg-canvas`)**: Primary application background.
- **Carbon Surface (`#11141B`, `--color-bg-surface`)**: Cards, tables, sidebar, and mobile bottom sheet containers.
- **Slate Elevated (`#181C26`, `--color-bg-elevated`)**: Modals, popovers, command palette, and active hover rows.
- **Hairline Subtle (`#232836`, `--color-border-subtle`)**: Primary card and table dividers (`1px solid`).
- **Steel Border (`#32394C`, `--color-border-strong`)**: Focused inputs and interactive borders.

### Text Hierarchy
- **Crisp Ice (`#F3F5F9`, `--color-text-primary`)**: Headings, project names, and active controls.
- **Cool Pewter (`#9BA3B5`, `--color-text-secondary`)**: Metadata, hostnames, and secondary descriptions.
- **Muted Slate (`#646D82`, `--color-text-muted`)**: Timestamps, masked placeholders, and captions.

### Security, Trust & Status Semantics
- **Electric Indigo (`#6366F1`, `--color-accent-primary`)**: Primary CTAs, active tabs, and focus rings.
- **Emerald Verified (`#10B981`, `--color-status-healthy`)**: Healthy DB/site ping, verified backup SHA-256, and `AAL2 Passkey + 2FA Verified` badge.
- **Amber Drift (`#F59E0B`, `--color-status-warning`)**: Env drift, duplicate host across projects, or expiring SSL/token alerts.
- **Crimson Alert (`#EF4444`, `--color-status-critical`)**: Security gate locked, missing `.gitignore` for `.env`, or failed backup.
- **Cyan Shield (`#06B6D4`, `--color-status-redacted`)**: `Secrets Redacted` AI/MCP privacy indicator.

### Entity Accents (Dependency Graph)
- **Postgres / Neon (`#34D399`, `--color-entity-postgres`)**
- **Redis / Upstash (`#FB7185`, `--color-entity-redis`)**
- **Vercel Hosting (`#E2E8F0`, `--color-entity-vercel`)**
- **Cloudflare (`#FB923C`, `--color-entity-cloudflare`)**
- **S3 & Google Drive Backups (`#60A5FA`, `--color-entity-storage`)**
- **AI Copilot (`#A78BFA`, `--color-entity-ai`)**
- **MCP Server (`#2DD4BF`, `--color-entity-mcp`)**

## 3. Typography Rules
- **UI Sans:** `Inter`, `Geist`, system-ui (with `IBM Plex Sans Arabic` fallback for Arabic copy).
- **Code & Secrets Mono:** `JetBrains Mono`, `Geist Mono`, monospace — mandatory for `.env` keys, DB hosts, SHA-256 checksums, 6-digit TOTP codes, and latency metrics (`font-variant-numeric: tabular-nums`).

## 4. Component Stylings & Cross-Platform Density
- **Corners:** `6px` buttons/inputs (`rounded-md`), `10px` cards (`rounded-[10px]`), `14px` modals/drawers.
- **Touch Targets:** Minimum `44px` height on Mobile (`apps/mobile`); compact `34px–38px` controls on Desktop Web (`apps/web`).
- **Secret Rows:** Values masked by default (`••••••••••••`), reveal requires active AAL2 step-up session and auto-hides after 30s.
