import "server-only";

import { spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { downloadBackup, runEncryptedBackup, TRANSFER_MS } from "@dev-tower/backup";
import { decryptSecret, redactTextForAI } from "@dev-tower/core";
import type { Prisma } from "@prisma/client";
import { readOnlyProjects, readOnlyReason, type CurrentWorkspace } from "./members";
import { after } from "next/server";
import { Client } from "pg";
import { sendWork, type Work } from "./backup-work";
import prisma from "./db";
import { formatBytes } from "./format";
import { pushNewAlerts } from "./push";
import { SecurityGateError } from "./security-gate";
import { destinationOf, destinationsFor, noteUpload } from "./storage";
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

// ---------------------------------------------------------------- postgres tools

/** On Vercel: the tools and their libraries, put there by scripts/pg-tools.sh. */
const BUNDLED = join(process.cwd(), ".pg");

/** PG_BIN_DIR, else the ones shipped with a Vercel deploy, else the newest PostgreSQL install on Windows, else PATH. */
function pgBinDir() {
  if (process.env.PG_BIN_DIR) return process.env.PG_BIN_DIR;
  if (process.env.VERCEL) return join(BUNDLED, "bin");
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
    const child = spawn(cmd, args, { env: { ...process.env, ...(process.env.VERCEL && { LD_LIBRARY_PATH: join(BUNDLED, "lib") }), ...env }, windowsHide: true });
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
  return { full, withoutPassword: u.toString(), env: { PGPASSWORD: password, PGCONNECT_TIMEOUT: "10" } };
}

async function withClient<T>(url: string, fn: (c: Client) => Promise<T>) {
  const client = new Client({ connectionString: url, connectionTimeoutMillis: 10_000 });
  await client.connect().catch((err: Error) => {
    throw err.message === "timeout expired" ? new Error("The connection to the database timed out.") : err;
  });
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

// ---------------------------------------------------------------- starting work

/** Starts work whose rows are already RUNNING, after the response. On Vercel each gets a function of its own. */
export async function startWork(kind: Work["kind"], ids: string[], userId?: string) {
  if (process.env.VERCEL) {
    await Promise.all(ids.map((id) => start({ kind, id, userId })));
    return;
  }
  // One after the other; those still waiting their turn count as alive too.
  after(() =>
    withHeartbeat(ids, async () => {
      for (const id of ids) await runWork({ kind, id, userId });
    }),
  );
}

async function start(work: Work) {
  const at = Date.now();
  try {
    const res = await sendWork(work, at);
    if (!res.ok) throw new Error(`it answered ${res.status}`);
  } catch (err) {
    console.error(`[dev-tower] ${work.kind} didn't start: ${message(err)}`);
    await failUnstarted(work, at);
  }
}

/** The work's row, as long as nobody has started on it since `at`. */
const waiting = (work: Work, at: number) => ({ id: work.id, status: "RUNNING", aliveAt: { lte: new Date(at) } });
const isBackup = (work: Work) => work.kind === "backup" || work.kind === "final";

/** Takes the work, once. This first beat is what tells the sender it was taken. */
export async function claimWork(work: Work, at: number) {
  const claim = { where: waiting(work, at), data: { aliveAt: new Date(Math.max(Date.now(), at + 1)) } };
  const { count } = isBackup(work) ? await prisma.backupRun.updateMany(claim) : await prisma.restoreDrill.updateMany(claim);
  return count > 0;
}

/** Nobody took it. If someone did and only the answer got lost, the row has a beat and stays as it is. */
async function failUnstarted(work: Work, at: number) {
  const job = { select: { project: { select: { id: true, workspaceId: true } } } };
  if (isBackup(work)) {
    const { count } = await prisma.backupRun.updateMany({
      where: waiting(work, at),
      data: { status: "FAILED", stage: "unstarted", error: "The backup couldn't be started.", finishedAt: new Date() },
    });
    if (!count) return;
    const run = await prisma.backupRun.findUniqueOrThrow({ where: { id: work.id }, select: { number: true, job } });
    await projectEvent(run.job.project.id, `Backup #${run.number} failed: it couldn't be started`, null);
    await pushNewAlerts(run.job.project.workspaceId).catch((err) => console.error("[dev-tower] push failed", message(err)));
    return;
  }
  const restore = work.kind === "restore";
  const { count } = await prisma.restoreDrill.updateMany({
    where: waiting(work, at),
    data: { status: "FAILED", error: `The ${restore ? "restore couldn't be started, so production wasn't touched" : "drill couldn't be started"}. Try again.`, finishedAt: new Date() },
  });
  if (!count) return;
  const drill = await prisma.restoreDrill.findUniqueOrThrow({ where: { id: work.id }, select: { run: { select: { number: true, job } } } });
  await projectEvent(drill.run.job.project.id, `${restore ? "Restore" : "Restore drill"} of backup #${drill.run.number} couldn't be started`, null);
}

export function runWork({ kind, id, userId }: Work) {
  const left = transferTime();
  return withHeartbeat([id], () =>
    kind === "backup" ? executeBackupRun(id, left)
    : kind === "final" ? backupAndDrill(userId!, id, left)
    : kind === "drill" ? runDrill(id, left)
    : restoreProduction(id, left),
  );
}

/**
 * How long an upload or download starting now may take. On Vercel all of one piece of work
 * shares the function's 5 minutes, so it also has to leave time to record how it went.
 * Elsewhere nothing ends the work, and a big backup on a slow line may need long.
 */
function transferTime() {
  if (!process.env.VERCEL) return () => 60 * 60_000;
  const end = Date.now() + 285_000;
  return () => Math.max(1, Math.min(TRANSFER_MS, end - Date.now()));
}
type TransferTime = ReturnType<typeof transferTime>;

/** Final backup, then a restore drill of it. */
async function backupAndDrill(userId: string, runId: string, left: TransferTime) {
  await executeBackupRun(runId, left);
  const run = await prisma.backupRun.findUnique({ where: { id: runId }, select: { status: true } });
  if (run?.status !== "OK" && run?.status !== "PARTIAL") return;
  try {
    if (await assertDrillable(userId, runId)) return;
    const drill = await prisma.restoreDrill.create({ data: { runId, status: "RUNNING" } });
    await withHeartbeat([drill.id], () => runDrill(drill.id, left));
  } catch (err) {
    console.error(`[dev-tower] final backup drill didn't start: ${message(err)}`);
  }
}

// ---------------------------------------------------------------- interrupted work

const BEAT_MS = 15_000;
/** No beat for this long: the server doing the work is gone. */
const LOST_MS = 2 * 60_000;

/** Does `work` while marking these runs and restores as alive. If the server dies the marks stop, and failInterrupted closes them. */
async function withHeartbeat(ids: string[], work: () => Promise<unknown>) {
  const beat = async () => {
    const mine = { where: { id: { in: ids }, status: "RUNNING" }, data: { aliveAt: new Date() } };
    await Promise.all([prisma.backupRun.updateMany(mine), prisma.restoreDrill.updateMany(mine)]).catch((err) => console.error("[dev-tower] heartbeat failed", message(err)));
  };
  const timer = setInterval(beat, BEAT_MS);
  try {
    await work();
  } catch (err) {
    // It couldn't even record its own failure, e.g. the database went away.
    console.error("[dev-tower] backup work stopped", message(err));
    closeInterruptedLater();
  } finally {
    clearInterval(timer);
  }
}

/** Checks again once the last beat of work that just died is old enough to tell. */
export function closeInterruptedLater() {
  setTimeout(() => failInterrupted().catch((err) => console.error("[dev-tower] couldn't close interrupted backups", message(err))), LOST_MS + BEAT_MS).unref();
}

/** Marks backups and restores whose server died as failed. Left "RUNNING", they'd block every later backup of that database. */
export async function failInterrupted() {
  const lost = { status: "RUNNING", aliveAt: { lt: new Date(Date.now() - LOST_MS) } };
  const project = { select: { id: true, workspaceId: true } };
  const [runs, drills] = await Promise.all([
    prisma.backupRun.findMany({ where: lost, select: { id: true, number: true, job: { select: { project } } } }),
    prisma.restoreDrill.findMany({ where: lost, select: { id: true, target: true, safetyRunId: true, run: { select: { number: true, job: { select: { project } } } } } }),
  ]);

  for (const run of runs) {
    // Another server may be closing it too; the one that changes the row reports it.
    const { count } = await prisma.backupRun.updateMany({
      where: { ...lost, id: run.id },
      data: { status: "FAILED", stage: "interrupted", error: "The server stopped during this backup.", finishedAt: new Date() },
    });
    if (!count) continue;
    await projectEvent(run.job.project.id, `Backup #${run.number} failed: the server stopped`, null);
    await pushNewAlerts(run.job.project.workspaceId).catch((err) => console.error("[dev-tower] push failed", message(err)));
  }

  for (const drill of drills) {
    let error = "The server stopped during this drill.";
    if (drill.target === "production") {
      const safety = drill.safetyRunId ? await prisma.backupRun.findUnique({ where: { id: drill.safetyRunId } }) : null;
      error =
        safety?.status === "OK" || safety?.status === "PARTIAL"
          ? `The server stopped during this restore. It runs in one transaction, so production has all of the backup's data or none of it: check before you retry. Safety backup #${safety.number} has the data from before.`
          : "The server stopped before the restore began, so production wasn't touched.";
    }
    const { count } = await prisma.restoreDrill.updateMany({ where: { ...lost, id: drill.id }, data: { status: "FAILED", error, finishedAt: new Date() } });
    if (!count) continue;
    await projectEvent(drill.run.job.project.id, `${drill.target === "production" ? "Restore" : "Restore drill"} of backup #${drill.run.number} failed: the server stopped`, null);
    // The scratch database holds a full copy of the data, so it can't stay behind.
    if (drill.target === "scratch" && drillDatabaseUrl()) await dropScratch(scratchName(drill.id)).catch(() => undefined);
  }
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
 * the new ones, which the caller hands to `startWork`.
 */
/** `final`: a shut down's last backup, allowed even on a read-only project. */
export async function createBackupRuns(ws: BackupWorkspace, scope: { projectId?: string; jobId?: string; final?: boolean }) {
  if (ws.owner.deleteAt) {
    throw new SecurityGateError("Backups are paused: the owner's account is scheduled for deletion.", 409, "READ_ONLY");
  }
  await failInterrupted();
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
    const inUse = (await destinationsFor(ws.id)).filter((d) => d.driver).map((d) => d.target);
    for (const l of targets) {
      const job =
        (await prisma.backupJob.findFirst({ where: { projectId: l.projectId, resourceId: l.resourceId } })) ??
        (await prisma.backupJob.create({
          data: { projectId: l.projectId, resourceId: l.resourceId, targets: inUse },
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

/** What to say once a backup or restore has run for 10 seconds: it goes on without the page. Empty before that. */
export function stillWorking(startedAt: Date, now = new Date()) {
  return now.getTime() - startedAt.getTime() > 10_000 ? "Still working. You can leave; it keeps going." : "";
}

/** What happened in a run, for the run page and the phone's incident screen. */
export function describeRun(run: { status: string; stage: string | null; startedAt: Date }, failedLabels: string[]) {
  return run.status === "RUNNING" ? stillWorking(run.startedAt) || "This backup is running."
    : run.stage === "interrupted" ? `The server stopped while this backup was running${process.env.VERCEL ? ", or it took longer than the 5 minutes it gets" : ""}, so it never finished. Run it again; earlier good backups stay restorable.`
    : run.stage === "unstarted" ? "Dev Tower couldn't start this backup, so nothing was dumped. Run it again; earlier good backups stay restorable."
    : run.status === "OK" ? "The dump was encrypted on this server and every destination accepted it."
    : run.stage === "upload" && run.status === "PARTIAL" ? `The dump was encrypted, but ${failedLabels.join(" and ")} didn't accept it. The other copies are fine and stay restorable.`
    : run.stage === "upload" ? "The dump was encrypted, but no destination accepted it. You have no copy from this run; earlier good backups stay restorable."
    : run.stage === "tools" ? "pg_dump isn't installed on this server, so nothing was dumped."
    : run.stage === "encrypt" ? "The dump worked, but encrypting it failed, so nothing was uploaded."
    : run.stage === "dump" ? "Dev Tower connected, but pg_dump failed, so nothing was uploaded."
    : "Dev Tower couldn't connect to the database, so nothing was dumped.";
}

async function executeBackupRun(runId: string, left: TransferTime) {
  const log = logger();
  let stage = "connect";
  /** Moves on to the next stage and saves it for the pages that follow the run. Not saving it must not stop a backup. */
  const enter = async (next: string) => {
    stage = next;
    await prisma.backupRun
      .updateMany({ where: { id: runId, status: "RUNNING" }, data: { stage } })
      .catch((err) => console.error("[dev-tower] couldn't save the backup's stage", message(err)));
  };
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

    await enter("dump");
    const dump = await exec(pgBin("pg_dump"), ["--format=custom", "--no-owner", "--no-privileges", `--dbname=${db.withoutPassword}`], db.env);
    if (dump.code !== 0) throw new StageError("dump", `pg_dump failed: ${lastLine(dump.stderr)}`);
    log.say(`dump ok · ${formatBytes(dump.stdout.byteLength)}`);

    await enter("encrypt");
    const dests = (await destinationsFor(project.workspaceId)).filter((d) => d.driver);
    if (dests.length === 0) throw new StageError("upload", "No backup destination is set up. Connect one in Settings › Storage.");
    // Sealed for the workspace owner's Recovery Kit.
    const kit = project.workspace.owner.recoveryKit;
    const result = await runEncryptedBackup({
      projectId: project.slug,
      resourceName: `${resource.provider}-${resource.databaseName || "db"}`.replace(/[^a-z0-9-]+/gi, "-"),
      rawDump: dump.stdout,
      masterKey,
      drivers: dests.map((d) => d.driver!),
      kit: kit && { kitId: kit.kitId, publicKey: Buffer.from(kit.publicKey, "base64url") },
      uploadMs: left,
      onEncrypted: () => enter("upload"),
    });
    log.say(`encrypt ok · AES-256-GCM · sha256:${fingerprint(result.metadata.plaintextSha256)}${result.kitId ? ` · locked to ${result.kitId}` : " · no Recovery Kit yet"}`);

    for (const u of result.uploads) {
      const { label, storageId } = dests.find((d) => d.target === u.target)!;
      await noteUpload(storageId, u.ok ? null : u.error);
      log.say(u.ok ? `${label} upload ok` : `${label} upload failed: ${u.error}`);
      await prisma.backupSnapshot.create({
        data: {
          jobId: run.jobId,
          runId,
          target: u.target,
          storageId,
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

function scratchName(drillId: string) {
  return `dt_drill_${drillId.slice(-12).toLowerCase()}`;
}

function dropScratch(name: string) {
  return withClient(connection(drillDatabaseUrl()!).full, (c) => c.query(`drop database if exists ${c.escapeIdentifier(name)} with (force)`));
}

/** Throws when the run can't be drilled; returns a drill already running, if any. */
export async function assertDrillable(userId: string, runId: string) {
  await failInterrupted();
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
async function downloadRun(
  workspaceId: string,
  run: { plaintextSha256: string | null; snapshots: { status: string; target: string; storageId: string | null; remoteId: string | null; remoteKey: string }[] },
  left: TransferTime,
) {
  const uploaded = run.snapshots.filter((s) => s.status === "UPLOADED").sort((a, b) => Number(b.target === "local") - Number(a.target === "local"));
  // One copy that can't be read (an expired account, a deleted file) must not hide a good one, nor use up its time.
  let failure: string | null = null;
  for (const [i, snapshot] of uploaded.entries()) {
    const dest = await destinationOf(workspaceId, snapshot);
    if (!dest) continue;
    try {
      const raw = await downloadBackup(dest.driver!, snapshot.remoteId ?? snapshot.remoteKey, run.plaintextSha256!, process.env.VAULT_MASTER_KEY!, left() / (uploaded.length - i));
      return { raw, label: dest.label };
    } catch (err) {
      failure = `${dest.label}: ${message(err)}`;
    }
  }
  if (failure) throw new StageError("download", `No copy of this backup could be read. ${failure}`);
  throw new StageError("download", "The storage holding this backup was disconnected. The file is still there; if it was locked to your Recovery Kit, dt restore opens it.");
}

async function runDrill(drillId: string, left: TransferTime) {
  const log = logger();
  const drill = await prisma.restoreDrill.findUniqueOrThrow({
    where: { id: drillId },
    include: { run: { include: { snapshots: true, job: { include: { project: true } } } } },
  });
  const { run } = drill;
  const scratch = scratchName(drill.id);
  const admin = connection(drillDatabaseUrl()!);
  let created = false;

  try {
    const { raw, label } = await downloadRun(run.job.project.workspaceId, run, left);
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
      await dropScratch(scratch)
        .then(() => log.say(`scratch database ${scratch} dropped`))
        .catch((e) => console.error(`[dev-tower] couldn't drop scratch database ${scratch}: ${message(e)}`));
      await prisma.restoreDrill.update({ where: { id: drillId }, data: { log: log.text() } });
    }
  }
}

// ---------------------------------------------------------------- restore to production

/** Checks a run can replace production; returns the project's name, which the user types to confirm. */
export async function assertRestorable(userId: string, runId: string) {
  await failInterrupted();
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
async function restoreProduction(drillId: string, left: TransferTime) {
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
    await withHeartbeat([safety.id], () => executeBackupRun(safety.id, left));
    const safe = await prisma.backupRun.findUniqueOrThrow({ where: { id: safety.id } });
    if (safe.status !== "OK" && safe.status !== "PARTIAL") {
      log.say(`safety backup #${safe.number} failed: ${safe.error}`);
      await fail(`The safety backup failed, so production wasn't touched: ${safe.error ?? "it didn't finish."}`);
      await projectEvent(project.id, `Restore of backup #${run.number} stopped: safety backup failed`, null);
      return;
    }
    log.say(`safety backup #${safe.number} ok · current data saved`);

    // 2. The chosen backup.
    const { raw, label } = await downloadRun(project.workspaceId, run, left);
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
