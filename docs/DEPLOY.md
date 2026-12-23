# Deploying Dev Tower

Everything runs on Vercel and Neon.

| Part | Where |
|---|---|
| Site, API, sign-in, backups | Vercel, Frankfurt (`apps/web/vercel.json`) |
| App database | Neon project 1, Frankfurt |
| Scratch databases for drills, and backup files | Neon project 2, Frankfurt |

`apps/web/scripts/pg-tools.sh` installs `pg_dump` and `pg_restore` during Vercel's build, and they ship with the
functions that use them. Each backup, drill or restore runs in a function of its own and has 5 minutes and 2 GB of
memory on the Hobby plan. One that takes longer is marked failed; a database that big needs a plan with longer
functions.

Settings live in `apps/web/.env.vercel.local`, which Git ignores. Keep a copy of `VAULT_MASTER_KEY` in a password
manager: without it no stored secret can be read. Never reuse the development database or its keys.

## 1. Neon

1. Make a project for the app: Postgres 18, region AWS Europe (Frankfurt). From **Connect**, copy the pooled URL into
   `DATABASE_URL` and the direct one into `DIRECT_URL`.
2. Make a second project, same version and region. Its direct URL is `BACKUP_DRILL_DATABASE_URL`.
3. Create the tables:

   ```
   pnpm --filter @dev-tower/web db:deploy
   ```

   Run this again before deploying any version that adds a migration.

## 2. Vercel

1. Add New › Project › this repository. Name it `dev-tower` and set **Root Directory** to `apps/web`.
2. Put the Resend key into `RESEND_API_KEY`, then paste the whole settings file into Environment Variables, for
   Production only. Deploy.
3. If Vercel gave the project another address, correct `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL` and `WEBAUTHN_RP_ID`
   and redeploy before anyone signs up. Passkeys belong to the address they were made on.

If every page answers 500, a setting is missing: the function log says "Dev Tower can't start" and names it.

## 3. First run

1. Create your account with the address of your Resend account; until a domain is verified there, no other address
   gets mail. Then set up the Passkey, 2FA and recovery codes.
2. In Neon project 2, make a storage bucket and a credential with `storage:read` and `storage:write`. In Settings ›
   Storage, connect S3 with the endpoint, region and keys Neon shows for S3 clients. The free plan holds 5 GB.
3. Sign the CLI in with `dt login --api https://dev-tower.vercel.app`, scan one project, run a backup, then a drill.

Backups in Neon share an account with the databases they protect. Save the Recovery Kit, and connect Google Drive or
another S3 later for a copy outside Neon.
