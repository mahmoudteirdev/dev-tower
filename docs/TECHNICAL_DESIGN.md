# Technical design

How Dev Tower is put together. For putting it online, see [DEPLOY.md](DEPLOY.md). For how it looks, see the
[design system](../packages/design-tokens/DESIGN.md).

## Parts

| Part | Role |
|---|---|
| `apps/web` | The public site, the signed-in app and the API, in one Next.js app |
| `apps/mobile` | Expo app. Paired from the web with a QR code or a typed code, and holds its own signing key |
| `packages/core` | Vault encryption, redaction, project scanner, sign-in gate. No framework code |
| `packages/backup` | Backup file format, Recovery Kit, and the local folder, S3 and Google Drive drivers |
| `packages/ai` | Copilot prompts for the provider the user picked, with their own key |
| `packages/cli` | `dt`, bundled into one file with esbuild |
| `packages/mcp` | Forwards an AI client's calls to the API over stdio. All checks happen on the server |

## Showing a secret

One proof opens one key. The proof is a Passkey answer or a 2FA code sent with the request itself.

```mermaid
sequenceDiagram
  actor User
  participant Web as Browser
  participant API as Next.js API
  participant DB as App database
  User->>Web: Reveal DATABASE_URL
  Web->>API: Ask for a challenge
  API-->>Web: One-time challenge
  User->>Web: Passkey, or a 2FA code
  Web->>API: Project, key and proof
  API->>DB: Session, Passkey, 2FA and role
  API->>API: Check the proof and use it up
  API->>DB: Read the encrypted value
  API->>API: Decrypt with the vault key
  API->>DB: Write it to the project's history
  API-->>Web: Value, hidden again after 30 seconds
```

Each value has its own salt, IV and key. scrypt turns `VAULT_MASTER_KEY`, which is never in the database, into a root
key once per server; HKDF makes each value's key from that and its salt. Values stored before this (format 1) ran scrypt
for each one. They still open, and the next scan moves them. A SHA-256 hash is stored next to each value so environments can be compared without decrypting.

## Backup and restore drill

On Vercel each backup, drill or restore runs in a function of its own. The app calls itself with a signed request, so
one long job can't hold up another.

```mermaid
sequenceDiagram
  actor User
  participant App as Next.js app
  participant Job as Backup function
  participant Source as Your database
  participant Store as S3 or Google Drive
  participant Scratch as Scratch database
  User->>App: Run backup now
  App->>Job: Signed request with the run's id
  Job->>Source: pg_dump and row counts
  Job->>Job: Compress and encrypt
  Job->>Store: Upload to every destination
  User->>App: Start restore drill
  App->>Job: Signed request with the drill's id
  Job->>Store: Download and check SHA-256
  Job->>Scratch: Create it, then pg_restore
  Job->>Scratch: Count rows and compare
  Job->>Scratch: Drop it
  Job-->>App: Passed or failed
```

A backup is encrypted with a random key. That key is locked twice: with the server's vault key, so drills and restores
work in the app, and with the public key of the user's Recovery Kit, so `dt restore --kit` works without an account.
Backups made before a kit exists have only the first lock.

A running job writes a heartbeat. One that stopped is closed the next time the server starts or work begins, so
nothing has to keep the database awake.

## What AI sees

The Copilot and the MCP tools read project structure: names, hosts, key names and backup states. Before a Copilot prompt
leaves the server, known vault values, connection credentials and common token formats are replaced with a label.
MCP tokens carry scopes (`topology:read`, `db.links:read`, `env.keys:read`, `backups:read`), expire after 7, 30 or 90
days, and every call is logged.

## Database

The main tables. The [Prisma schema](../apps/web/prisma/schema.prisma) has every table and field.

```mermaid
erDiagram
  USER ||--o{ WORKSPACE : owns
  USER ||--o{ WORKSPACE_MEMBER : joins
  USER ||--o{ PASSKEY : has
  USER ||--o{ DEVICE_TOKEN : "signs in with"
  USER ||--o| RECOVERY_KIT : keeps
  WORKSPACE ||--o{ WORKSPACE_MEMBER : has
  WORKSPACE ||--o{ PROJECT : holds
  WORKSPACE ||--o{ STORAGE_CONNECTION : "stores backups in"
  WORKSPACE ||--o{ COST_ITEM : pays
  PROJECT ||--o{ ENVIRONMENT : has
  ENVIRONMENT ||--o{ ENCRYPTED_SECRET : holds
  PROJECT ||--o{ PROJECT_RESOURCE_LINK : uses
  INFRA_RESOURCE ||--o{ PROJECT_RESOURCE_LINK : "used by"
  PROJECT ||--o{ PROJECT_EVENT : records
  PROJECT ||--o{ LEAK_INCIDENT : has
  LEAK_INCIDENT ||--o{ LEAK_KEY : tracks
  PROJECT ||--o| SHUTDOWN : "retired by"
  PROJECT ||--o{ BACKUP_JOB : has
  BACKUP_JOB ||--o{ BACKUP_RUN : runs
  BACKUP_RUN ||--o{ BACKUP_SNAPSHOT : "copied to"
  BACKUP_RUN ||--o{ RESTORE_DRILL : "proven by"
  DEVICE_TOKEN ||--o{ MCP_AUDIT_LOG : writes

  PROJECT {
    string slug
    string framework
    string hostingPlatform
    datetime archivedAt
  }
  ENCRYPTED_SECRET {
    string key
    string encryptedVal
    string valueHash
  }
  DEVICE_TOKEN {
    string kind "MOBILE, CLI or MCP"
    string tokenHash
    string scopes
    datetime expiresAt
  }
  BACKUP_RUN {
    string status
    int bytes
    string plaintextSha256
    json tables
  }
  RESTORE_DRILL {
    string status
    int rows
    json mismatches
  }
```

## Limits today

- Nothing runs on a schedule. A backup starts when someone starts it.
- On Vercel's Hobby plan a job has 5 minutes and 2 GB of memory. One that takes longer is marked failed.
- Plans and their limits are enforced, but no payment provider is connected.
