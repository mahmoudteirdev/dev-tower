import "server-only";

import { spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  downloadBackup,
  GoogleDriveBackupDriver,
  LocalFolderBackupDriver,
  runEncryptedBackup,
  S3BackupDriver,
  type BackupStorageDriver,
  type BackupTargetType,
} from "@dev-tower/backup";
import { decryptSecret, redactTextForAI } from "@dev-tower/core";
import type { Prisma } from "@prisma/client";
import { readOnlyProjects, readOnlyReason, type CurrentWorkspace } from "./members";
import { Client } from "pg";
import prisma from "./db";
import { formatBytes } from "./format";
import { pushNewAlerts } from "./push";
import { SecurityGateError } from "./security-gate";
import { fingerprint } from "./workspace";

/**
 * Backups run on this server: pg_dump the database (its URL comes from the
 * project's encrypted env), encrypt locally, upload to every destination.
 * Restore drills pg_restore an archive into a scratch database, compare row
 * counts with the ones taken at dump time, then drop the scratch database.
 */

const POSTGRES_PROVIDERS = new Set(["neon", "supabase", "postgres", "postgresql"]);
const ENV_ORDER = ["production", "preview", "local"];

export interface TableCount {
  table: string;
  rows: number;
}

// ---------------------------------------------------------------- destinations

export interface Destination {
  target: BackupTargetType;
  label: string;
  /** Where it writes, without credentials. */
  location: string | null;
  driver: BackupStorageDriver | null;
  /** What to set when it isn't configured. */
  setup: string;
}

export function destinations(): Destination[] {
  const env = process.env;
  const localDir = env.BACKUP_LOCAL_DIR ? resolve(env.BACKUP_LOCAL_DIR) : null;
  const s3 = env.BACKUP_S3_BUCKET && env.BACKUP_S3_ACCESS_KEY_ID && env.BACKUP_S3_SECRET_ACCESS_KEY;
  const drive = env.GOOGLE_DRIVE_CLIENT_ID && env.GOOGLE_DRIVE_CLIENT_SECRET && env.GOOGLE_DRIVE_REFRESH_TOKEN;
  return [
    {
      target: "local",
      label: "Local folder",
      location: localDir,
      driver: localDir ? new LocalFolderBackupDriver(localDir) : null,
      setup: "Set BACKUP_LOCAL_DIR in apps/web/.env",
    },
    {
      target: "s3",
      label: "AWS S3",
      location: s3 ? `s3://${env.BACKUP_S3_BUCKET}/${env.BACKUP_S3_REGION ?? ""}` : null,
      driver: s3
        ? new S3BackupDriver({
            bucket: env.BACKUP_S3_BUCKET!,
            region: env.BACKUP_S3_REGION || "us-east-1",
            accessKeyId: env.BACKUP_S3_ACCESS_KEY_ID!,
            secretAccessKey: env.BACKUP_S3_SECRET_ACCESS_KEY!,
            endpoint: env.BACKUP_S3_ENDPOINT || undefined,
          })
        : null,
      setup: "Set the BACKUP_S3_* keys in apps/web/.env",
    },
    {
      target: "google_drive",
      label: "Google Drive",
      location: drive ? "Drive › Dev Tower Backups" : null,
      driver: drive
        ? new GoogleDriveBackupDriver({
            clientId: env.GOOGLE_DRIVE_CLIENT_ID!,
            clientSecret: env.GOOGLE_DRIVE_CLIENT_SECRET!,
            refreshToken: env.GOOGLE_DRIVE_REFRESH_TOKEN!,
            folderId: env.GOOGLE_DRIVE_FOLDER_ID || undefined,
          })
        : null,
      setup: "Set the GOOGLE_DRIVE_* keys in apps/web/.env",
    },
  ];
}

// ---------------------------------------------------------------- postgres tools

/** PG_BIN_DIR, else the newest PostgreSQL install on Windows, else PATH. */
function pgBinDir() {
  if (process.env.PG_BIN_DIR) return process.env.PG_BIN_DIR;
  const base = "C:\\Program Files\\PostgreSQL";
  if (process.platform !== "win32" || !existsSync(base)) return null;
  const newest = readdirSync(base)
    .filter((v) => existsSync(join(base, v, "bin", "pg_dump.exe")))
    .sort((a, b) => Number(b) - Number(a))[0];
  return newest ? join(base, newest, "bin") : null;
}

function pgBin(name: "pg_dump" | "pg_restore") {
  const dir = pgBinDir();
  const exe = process.platform === "win32" ? `${name}.exe` : name;
  return dir ? join(dir, exe) : exe;
}

function exec(cmd: string, args: string[], env: Record<string, string> = {}, stdin?: Buffer) {
  return new Promise<{ code: number; stdout: Buffer; stderr: string }>((done, fail) => {
    const child = spawn(cmd, args, { env: { ...process.env, ...env }, windowsHide: true });
    const out: Buffer[] = [];
    let err = "";
    child.stdout.on("data", (d: Buffer) => out.push(d));
    child.stderr.on("data", (d: Buffer) => (err += d.toString()));
    child.on("error", fail);
    child.on("close", (code) => done({ code: code ?? 1, stdout: Buffer.concat(out), stderr: err }));
    if (stdin) child.stdin.end(stdin);
    else child.stdin.end();
  });
}

/** "pg_dump (PostgreSQL) 18.1", or null when the tools aren't installed. */
export async function pgToolsVersion() {
  try {
    const { code, stdout } = await exec(pgBin("pg_dump"), ["--version"]);
    return code === 0 ? stdout.toString().trim() : null;
  } catch {
    return null;
  }
}

/**
 * A connection for the CLI tools and for `pg`: Neon's pooler can't serve
 * pg_dump, so use the direct host. The password goes in PGPASSWORD, never in
 * the command line.
 */
function connection(url: string, database?: string) {
  const u = new URL(url);
  if (u.hostname.endsWith(".neon.tech")) u.hostname = u.hostname.replace("-pooler.", ".");
  if (database) u.pathname = `/${database}`;
  const full = u.toString();
  const password = decodeURIComponent(u.password);
  u.password = "";
  return { full, withoutPassword: u.toString(), env: { PGPASSWORD: password } };
}

async function withClient<T>(url: string, fn: (c: Client) => Promise<T>) {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

/** Exact row count of every user table. */
function tableCounts(url: string) {
  return withClient(url, async (c) => {
    const { rows } = await c.query<{ schemaname: string; relname: string }>(
      "select schemaname, relname from pg_stat_user_tables order by 1, 2",
    );
    const counts: TableCount[] = [];
    for (const r of rows) {
      const q = `select count(*)::bigint as n from ${c.escapeIdentifier(r.schemaname)}.${c.escapeIdentifier(r.relname)}`;
      const res = await c.query<{ n: string }>(q);
      counts.push({ table: `${r.schemaname}.${r.relname}`, rows: Number(res.rows[0]!.n) });
    }
    return counts;
  });
}

// ---------------------------------------------------------------- logging

class StageError extends Error {
  constructor(
    readonly stage: string,
    message: string,
  ) {
    super(message);
  }
}

function logger() {
  const lines: string[] = [];
  const say = (line: string) => lines.push(`${new Date().toISOString().slice(11, 19)} ${redactTextForAI(line)}`);
  return { say, text: () => lines.join("\n") };
}

function lastLine(text: string) {
  return text.trim().split("\n").filter(Boolean).at(-1) ?? "";
}

function message(err: unknown) {
  return redactTextForAI(err instanceof Error ? err.message : String(err));
}

// ---------------------------------------------------------------- backups

type BackupWorkspace = Pick<CurrentWorkspace, "id" | "kind" | "ownerId" | "owner">;

/** Databases Dev Tower can back up: Postgres resources linked to the workspace's projects. */
export async function backupTargets(workspaceId: string, projectId?: string) {
  const links = await prisma.projectResourceLink.findMany({
    where: { project: { workspaceId, archivedAt: null, ...(projectId && { id: projectId }) }, resource: { kind: "database" } },
    include: { resource: true },
  });
  return links.filter((l) => POSTGRES_PROVIDERS.has(l.resource.provider.toLowerCase()));
}

/**
 * Creates a RUNNING run per database (one job each). Returns every run id and
 * the new ones, which the caller runs with `executeBackupRun` after the response.
 */
/** `final`: a shut down's last backup, allowed even on a read-only project. */
export async function createBackupRuns(ws: BackupWorkspace, scope: { projectId?: string; jobId?: string; final?: boolean }) {
  if (ws.owner.deleteAt) {
    throw new SecurityGateError("Backups are paused: the owner's account is scheduled for deletion.", 409, "READ_ONLY");
  }
  let jobIds: string[];
  if (scope.jobId) {
    const job = await prisma.backupJob.findFirst({ where: { id: scope.jobId, project: { workspaceId: ws.id, archivedAt: null } } });
    if (!job) throw new SecurityGateError("Backup job not found.", 404, "NOT_FOUND");
    const reason = await readOnlyReason(ws, job.projectId);
    if (reason) throw new SecurityGateError(reason, 409, "READ_ONLY");
    jobIds = [job.id];
  } else {
    // Read-only projects (over the plan's limit) keep their last backup and stop new ones.
    const all = await backupTargets(ws.id, scope.projectId);
    const readOnly = scope.final ? new Set<string>() : await readOnlyProjects(ws, [...new Set(all.map((l) => l.projectId))]);
    const targets = all.filter((l) => !readOnly.has(l.projectId));
    if (all.length && !targets.length) {
      throw new SecurityGateError("These projects are read-only on the current plan, so they keep their last backup.", 409, "READ_ONLY");
    }
    jobIds = [];
    for (const l of targets) {
      const job =
        (await prisma.backupJob.findFirst({ where: { projectId: l.projectId, resourceId: l.resourceId } })) ??
        (await prisma.backupJob.create({
          data: { projectId: l.projectId, resourceId: l.resourceId, targets: destinations().filter((d) => d.driver).map((d) => d.target) },
        }));
      if (!jobIds.includes(job.id)) jobIds.push(job.id);
    }
  }
  if (jobIds.length === 0) {
    throw new SecurityGateError("No Postgres databases are linked to your projects yet. Run dt scan first.", 409, "NOTHING_TO_BACK_UP");
  }

  const runIds: string[] = [];
  const newRunIds: string[] = [];
  for (const jobId of jobIds) {
    // One run at a time per database.
    const running = await prisma.backupRun.findFirst({ where: { jobId, status: "RUNNING" } });
    if (running) {
      runIds.push(running.id);
      continue;
    }
    const run = await prisma.backupRun.create({ data: { jobId, status: "RUNNING" } });
    runIds.push(run.id);
    newRunIds.push(run.id);
  }
  return { runIds, newRunIds };
}

/** The database's URL from the project's own env (production first), decrypted only here. */
function databaseUrlFor(
  project: { name: string; resourceLinks: { resourceId: string; envKey: string }[]; environments: { name: string; secrets: { key: string; encryptedVal: string }[] }[] },
  resourceId: string,
) {
  const masterKey = process.env.VAULT_MASTER_KEY;
  if (!masterKey) throw new StageError("connect", "VAULT_MASTER_KEY isn't set on the server.");
  const envKey = project.resourceLinks.find((l) => l.resourceId === resourceId)?.envKey ?? "DATABASE_URL";
  const env = ENV_ORDER.map((n) => project.environments.find((e) => e.name === n)).find((e) => e?.secrets.some((s) => s.key === envKey));
  const secret = env?.secrets.find((s) => s.key === envKey);
  if (!env || !secret) {
    throw new StageError("connect", `No ${envKey} value is stored for ${project.name}. Run dt scan in its folder.`);
  }
  return { url: decryptSecret(secret.encryptedVal, masterKey), envKey, envName: env.name };
}

/** What happened in a run, for the run page and the phone's incident screen. */
export function describeRun(run: { status: string; stage: string | null }, failedLabels: string[]) {
  return run.status === "RUNNING" ? "This backup is still running."
    : run.status === "OK" ? "The dump was encrypted on this server and every destination accepted it."
    : run.stage === "upload" && run.status === "PARTIAL" ? `The dump was encrypted, but ${failedLabels.join(" and ")} didn't accept it. The other copies are fine and stay restorable.`
    : run.stage === "upload" ? "The dump was encrypted, but no destination accepted it. You have no copy from this run; earlier good backups stay restorable."
    : run.stage === "tools" ? "pg_dump isn't installed on this server, so nothing was dumped."
    : run.stage === "dump" ? "Dev Tower connected, but pg_dump failed, so nothing was uploaded."
    : "Dev Tower couldn't connect to the database, so nothing was dumped.";
}

export async function executeBackupRun(runId: string) {
  const log = logger();
  let stage = "connect";
  const run = await prisma.backupRun.findUniqueOrThrow({
    where: { id: runId },
    include: {
      job: {
        include: {
          resource: true,
          project: {
            include: {
              workspace: { select: { owner: { select: { recoveryKit: true } } } },
              resourceLinks: true,
              environments: { include: { secrets: true } },
            },
          },
        },
      },
    },
  });
  const { project, resource } = run.job;

  try {
    const masterKey = process.env.VAULT_MASTER_KEY!;
    const source = databaseUrlFor(project, resource.id);
    const db = connection(source.url);
    log.say(`using ${source.envKey} from ${source.envName} · ${resource.host}`);

    stage = "tools";
    const version = await pgToolsVersion();
    if (!version) throw new StageError("tools", "pg_dump wasn't found. Install the PostgreSQL 18 client tools, or set PG_BIN_DIR.");
    log.say(version);

    stage = "connect";
    const tables = await tableCounts(db.full).catch((e) => {
      throw new StageError("connect", `Couldn't connect: ${message(e)}`);
    });
    log.say(`connected · ${tables.length} tables · ${tables.reduce((n, t) => n + t.rows, 0).toLocaleString("en-US")} rows`);

    stage = "dump";
    const dump = await exec(pgBin("pg_dump"), ["--format=custom", "--no-owner", "--no-privileges", `--dbname=${db.withoutPassword}`], db.env);
    if (dump.code !== 0) throw new StageError("dump", `pg_dump failed: ${lastLine(dump.stderr)}`);
    log.say(`dump ok · ${formatBytes(dump.stdout.byteLength)}`);

    stage = "upload";
    const dests = destinations().filter((d) => d.driver);
    if (dests.length === 0) throw new StageError("upload", "No backup destination is set up. Set BACKUP_LOCAL_DIR or the S3 keys.");
    // Sealed for the workspace owner's Recovery Kit.
    const kit = project.workspace.owner.recoveryKit;
    const result = await runEncryptedBackup({
      projectId: project.slug,
      resourceName: `${resource.provider}-${resource.databaseName || "db"}`.replace(/[^a-z0-9-]+/gi, "-"),
      rawDump: dump.stdout,
      masterKey,
      drivers: dests.map((d) => d.driver!),
      kit: kit && { kitId: kit.kitId, publicKey: Buffer.from(kit.publicKey, "base64url") },
    });
    log.say(`encrypt ok · AES-256-GCM · sha256:${fingerprint(result.metadata.plaintextSha256)}${result.kitId ? ` · locked to ${result.kitId}` : " · no Recovery Kit yet"}`);

    for (const u of result.uploads) {
      const label = dests.find((d) => d.target === u.target)!.label;
      log.say(u.ok ? `${label} upload ok` : `${label} upload failed: ${u.error}`);
      await prisma.backupSnapshot.create({
        data: {
          jobId: run.jobId,
          runId,
          target: u.target,
          remoteKey: u.ok ? u.remoteKey : "",
          remoteId: u.ok ? u.remoteId : undefined,
          plaintextSha256: result.metadata.plaintextSha256,
          encryptedBytes: result.metadata.encryptedBytes,
          status: u.ok ? "UPLOADED" : "FAILED",
          error: u.ok ? null : redactTextForAI(u.error),
        },
      });
    }

    const failed = result.uploads.filter((u) => !u.ok);
    const status = failed.length === 0 ? "OK" : failed.length < result.uploads.length ? "PARTIAL" : "FAILED";
    await prisma.backupRun.update({
      where: { id: runId },
      data: {
        status,
        stage: failed.length ? "upload" : null,
        error: failed.length ? `${failed.map((f) => dests.find((d) => d.target === f.target)!.label).join(" and ")} didn't accept the upload.` : null,
        plaintextSha256: result.metadata.plaintextSha256,
        bytes: dump.stdout.byteLength,
        tables: tables as unknown as Prisma.InputJsonValue,
        kitId: result.kitId,
        log: log.text(),
        finishedAt: new Date(),
      },
    });
    await projectEvent(project.id, `Backup #${run.number} ${status === "OK" ? "uploaded" : status === "PARTIAL" ? "partly uploaded" : "failed"}`, fingerprint(result.metadata.plaintextSha256));
  } catch (err) {
    const msg = message(err);
    log.say(`run failed: ${msg}`);
    await prisma.backupRun.update({
      where: { id: runId },
      data: { status: "FAILED", stage: err instanceof StageError ? err.stage : stage, error: msg, log: log.text(), finishedAt: new Date() },
    });
    await projectEvent(project.id, `Backup #${run.number} failed`, null);
  }
  // A failed run opens an alert; paired phones hear about it now.
  await pushNewAlerts(project.workspaceId).catch((err) => console.error("[dev-tower] push failed", message(err)));
}

function projectEvent(projectId: string, what: string, fp: string | null) {
  return prisma.projectEvent.create({
    data: { projectId, actor: "Dev Tower", via: "backup worker", kind: "BACKUP", what, environment: "production", fingerprint: fp },
  });
}

// ---------------------------------------------------------------- restore drills

export function drillDatabaseUrl() {
  return process.env.BACKUP_DRILL_DATABASE_URL || null;
}

/** Throws when the run can't be drilled; returns a drill already running, if any. */
export async function assertDrillable(userId: string, runId: string) {
  const run = await prisma.backupRun.findFirst({
    where: { id: runId, job: { project: { workspace: { members: { some: { userId, role: { not: "VIEWER" } } } } } } },
    include: { snapshots: true, drills: { where: { status: "RUNNING" } } },
  });
  if (!run) throw new SecurityGateError("Backup run not found.", 404, "NOT_FOUND");
  if (!run.snapshots.some((s) => s.status === "UPLOADED") || !run.tables) {
    throw new SecurityGateError("This run has no uploaded backup to drill.", 409, "NOTHING_TO_DRILL");
  }
  if (!drillDatabaseUrl()) {
    throw new SecurityGateError("Set BACKUP_DRILL_DATABASE_URL so drills have somewhere to restore.", 409, "NO_DRILL_DATABASE");
  }
  return run.drills[0]?.id ?? null;
}

/** Downloads and decrypts a run's archive, preferring the local copy. */
async function downloadRun(run: { plaintextSha256: string | null; snapshots: { status: string; target: string; remoteId: string | null; remoteKey: string }[] }) {
  const dests = destinations();
  const snapshot = run.snapshots
    .filter((s) => s.status === "UPLOADED" && dests.some((d) => d.target === s.target && d.driver))
    .sort((a, b) => Number(b.target === "local") - Number(a.target === "local"))[0];
  if (!snapshot) throw new StageError("download", "No destination holding this backup is set up on this server.");
  const dest = dests.find((d) => d.target === snapshot.target)!;
  const raw = await downloadBackup(dest.driver!, snapshot.remoteId ?? snapshot.remoteKey, run.plaintextSha256!, process.env.VAULT_MASTER_KEY!);
  return { raw, label: dest.label };
}

export async function executeDrill(drillId: string) {
  const log = logger();
  const drill = await prisma.restoreDrill.findUniqueOrThrow({
    where: { id: drillId },
    include: { run: { include: { snapshots: true, job: { include: { project: true } } } } },
  });
  const { run } = drill;
  const scratch = `dt_drill_${drill.id.slice(-12).toLowerCase()}`;
  const admin = connection(drillDatabaseUrl()!);
  let created = false;

  try {
    const { raw, label } = await downloadRun(run);
    const dest = { label };
    log.say(`download ok from ${dest.label} · SHA-256 matches · decrypted ${formatBytes(raw.byteLength)}`);

    await withClient(admin.full, (c) => c.query(`create database ${c.escapeIdentifier(scratch)}`));
    created = true;
    log.say(`scratch database ${scratch} created`);

    const target = connection(drillDatabaseUrl()!, scratch);
    const restore = await exec(
      pgBin("pg_restore"),
      ["--no-owner", "--no-privileges", `--dbname=${target.withoutPassword}`],
      target.env,
      raw,
    );
    // pg_restore reports harmless errors (extensions, comments) too; row counts decide the result.
    log.say(restore.code === 0 ? "restore ok" : `restore finished with warnings: ${lastLine(restore.stderr)}`);

    const expected = run.tables as unknown as TableCount[];
    const restored = new Map((await tableCounts(target.full)).map((t) => [t.table, t.rows]));
    const mismatches = expected
      .filter((t) => restored.get(t.table) !== t.rows)
      .map((t) => ({ table: t.table, expected: t.rows, restored: restored.get(t.table) ?? null }));
    const rows = expected.reduce((n, t) => n + t.rows, 0);
    log.say(mismatches.length ? `compare: ${mismatches.length} of ${expected.length} tables differ` : `compare ok · ${expected.length} tables · ${rows.toLocaleString("en-US")} rows`);

    const passed = mismatches.length === 0;
    await prisma.restoreDrill.update({
      where: { id: drillId },
      data: {
        status: passed ? "PASSED" : "FAILED",
        source: dest.label,
        tables: expected.length,
        rows,
        mismatches: mismatches as unknown as Prisma.InputJsonValue,
        error: passed ? null : "Row counts in the restored copy don't match the backup.",
        log: log.text(),
        finishedAt: new Date(),
      },
    });
    if (passed) {
      await prisma.backupSnapshot.updateMany({ where: { runId: run.id, status: "UPLOADED" }, data: { restoreTestedAt: new Date() } });
    }
    await projectEvent(run.job.project.id, `Restore drill of backup #${run.number} ${passed ? "passed" : "failed"}`, null);
  } catch (err) {
    const msg = message(err);
    log.say(`drill failed: ${msg}`);
    await prisma.restoreDrill.update({ where: { id: drillId }, data: { status: "FAILED", error: msg, log: log.text(), finishedAt: new Date() } });
    await projectEvent(run.job.project.id, `Restore drill of backup #${run.number} failed`, null);
  } finally {
    if (created) {
      await withClient(admin.full, (c) => c.query(`drop database if exists ${c.escapeIdentifier(scratch)} with (force)`))
        .then(() => log.say(`scratch database ${scratch} dropped`))
        .catch((e) => console.error(`[dev-tower] couldn't drop scratch database ${scratch}: ${message(e)}`));
      await prisma.restoreDrill.update({ where: { id: drillId }, data: { log: log.text() } });
    }
  }
}

// ---------------------------------------------------------------- restore to production

/** Checks a run can replace production; returns the project's name, which the user types to confirm. */
export async function assertRestorable(userId: string, runId: string) {
  const run = await prisma.backupRun.findFirst({
    where: { id: runId, job: { project: { archivedAt: null, workspace: { members: { some: { userId, role: { not: "VIEWER" } } } } } } },
    include: { snapshots: true, job: { include: { project: true } } },
  });
  if (!run) throw new SecurityGateError("Backup run not found.", 404, "NOT_FOUND");
  if (!run.snapshots.some((s) => s.status === "UPLOADED") || !run.tables) {
    throw new SecurityGateError("This run has no uploaded backup to restore.", 409, "NOTHING_TO_RESTORE");
  }
  const busy = await prisma.backupRun.count({ where: { jobId: run.jobId, status: "RUNNING" } });
  const restoring = await prisma.restoreDrill.count({ where: { status: "RUNNING", target: "production", run: { jobId: run.jobId } } });
  if (busy || restoring) throw new SecurityGateError("A backup or restore of this database is running. Try again when it's done.", 409, "BUSY");
  return run.job.project.name;
}

/**
 * Replaces the live database with a backup: back up the current data first,
 * restore in one transaction (all or nothing), then compare row counts.
 */
export async function executeProductionRestore(drillId: string) {
  const log = logger();
  const drill = await prisma.restoreDrill.findUniqueOrThrow({
    where: { id: drillId },
    include: {
      run: {
        include: {
          snapshots: true,
          job: { include: { resource: true, project: { include: { resourceLinks: true, environments: { include: { secrets: true } } } } } },
        },
      },
    },
  });
  const { run } = drill;
  const { project, resource } = run.job;
  const fail = (error: string) =>
    prisma.restoreDrill.update({ where: { id: drillId }, data: { status: "FAILED", error, log: log.text(), finishedAt: new Date() } });

  try {
    // 1. Safety backup of what's there now. If it fails, production is never touched.
    const safety = await prisma.backupRun.create({ data: { jobId: run.jobId, status: "RUNNING" } });
    await prisma.restoreDrill.update({ where: { id: drillId }, data: { safetyRunId: safety.id } });
    await executeBackupRun(safety.id);
    const safe = await prisma.backupRun.findUniqueOrThrow({ where: { id: safety.id } });
    if (safe.status !== "OK" && safe.status !== "PARTIAL") {
      log.say(`safety backup #${safe.number} failed: ${safe.error}`);
      await fail(`The safety backup failed, so production wasn't touched: ${safe.error}`);
      await projectEvent(project.id, `Restore of backup #${run.number} stopped: safety backup failed`, null);
      return;
    }
    log.say(`safety backup #${safe.number} ok · current data saved`);

    // 2. The chosen backup.
    const { raw, label } = await downloadRun(run);
    log.say(`download ok from ${label} · SHA-256 matches · decrypted ${formatBytes(raw.byteLength)}`);

    // 3. Restore in one transaction: any error rolls everything back.
    const source = databaseUrlFor(project, resource.id);
    const target = connection(source.url);
    log.say(`restoring into ${source.envKey} from ${source.envName} · ${resource.host}`);
    const restore = await exec(
      pgBin("pg_restore"),
      ["--clean", "--if-exists", "--single-transaction", "--no-owner", "--no-privileges", `--dbname=${target.withoutPassword}`],
      target.env,
      raw,
    );
    if (restore.code !== 0) {
      const why = lastLine(restore.stderr);
      log.say(`restore stopped: ${why}`);
      await fail(`pg_restore stopped and rolled back, so the data is as it was: ${why}`);
      await projectEvent(project.id, `Restore of backup #${run.number} rolled back`, null);
      return;
    }
    log.say("restore ok · committed");

    // 4. Row counts must match the backup's.
    const expected = run.tables as unknown as TableCount[];
    const restored = new Map((await tableCounts(target.full)).map((t) => [t.table, t.rows]));
    const mismatches = expected
      .filter((t) => restored.get(t.table) !== t.rows)
      .map((t) => ({ table: t.table, expected: t.rows, restored: restored.get(t.table) ?? null }));
    const rows = expected.reduce((n, t) => n + t.rows, 0);
    const passed = mismatches.length === 0;
    log.say(passed ? `compare ok · ${expected.length} tables · ${rows.toLocaleString("en-US")} rows` : `compare: ${mismatches.length} of ${expected.length} tables differ`);
    await prisma.restoreDrill.update({
      where: { id: drillId },
      data: {
        status: passed ? "PASSED" : "FAILED",
        source: label,
        tables: expected.length,
        rows,
        mismatches: mismatches as unknown as Prisma.InputJsonValue,
        error: passed ? null : `Row counts differ from the backup. Safety backup #${safe.number} has the data from before.`,
        log: log.text(),
        finishedAt: new Date(),
      },
    });
    await projectEvent(project.id, `Restored ${source.envName} from backup #${run.number} (safety backup #${safe.number})${passed ? "" : ": row counts differ"}`, null);
  } catch (err) {
    const msg = message(err);
    log.say(`restore failed: ${msg}`);
    await fail(msg);
    await projectEvent(project.id, `Restore of backup #${run.number} failed`, null);
  }
}
