import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { GetObjectCommand, ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";
import { decryptBackupWithKit } from "@dev-tower/backup";
import { redactConnectionUrl } from "@dev-tower/core";
import { callerDir } from "./config";
import { pgConnection, pgRun, userTableCount } from "./pg";
import { readKitWords } from "./prompt";
import { c, CliError, ok, say, warn } from "./out";

const ARCHIVE = /\.dtbk\.enc$/;

export interface Archive {
  name: string;
  where: string;
  bytes: number;
  modified: Date;
  read: () => Promise<Buffer>;
}

const mb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const tables = (n: number) => count(n, "table");
const day = (d: Date) => d.toISOString().replace("T", " ").slice(0, 16) + " UTC";

function localArchives(path: string): Archive[] {
  const stat = statSync(path, { throwIfNoEntry: false });
  if (!stat) throw new CliError(`${path} doesn't exist.`);
  const one = (file: string, s = statSync(file)): Archive => ({ name: basename(file), where: file, bytes: s.size, modified: s.mtime, read: async () => readFileSync(file) });
  if (stat.isFile()) return [one(path, stat)];
  const found: Archive[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name === ".git") continue;
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (ARCHIVE.test(e.name)) found.push(one(p));
    }
  };
  walk(path);
  return found;
}

/** s3://bucket/prefix, with BACKUP_S3_* (or the usual AWS_*) credentials from the environment. */
async function s3Archives(source: string): Promise<Archive[]> {
  const m = /^s3:\/\/([^/]+)\/?(.*)$/.exec(source);
  if (!m) throw new CliError("Use s3://bucket or s3://bucket/prefix.");
  const [, bucket, prefix] = m as unknown as [string, string, string];
  const endpoint = process.env.BACKUP_S3_ENDPOINT || undefined;
  const client = new S3Client({
    region: process.env.BACKUP_S3_REGION || process.env.AWS_REGION || "auto",
    endpoint,
    forcePathStyle: Boolean(endpoint),
    credentials: process.env.BACKUP_S3_ACCESS_KEY_ID
      ? { accessKeyId: process.env.BACKUP_S3_ACCESS_KEY_ID, secretAccessKey: process.env.BACKUP_S3_SECRET_ACCESS_KEY ?? "" }
      : undefined,
    // A try ends when nothing arrives for a minute, however long a big archive takes on a slow line.
    requestHandler: { connectionTimeout: 10_000, socketTimeout: 60_000 },
  });
  const failed = (what: string, err: unknown) => {
    const why = err instanceof Error && err.name === "TimeoutError" ? "the storage timed out." : err instanceof Error ? err.message : String(err);
    return new CliError(`Couldn't read ${what}: ${why}`);
  };
  const found: Archive[] = [];
  let token: string | undefined;
  try {
    do {
      const page = await client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix || undefined, ContinuationToken: token }));
      for (const o of page.Contents ?? []) {
        if (!o.Key || !ARCHIVE.test(o.Key)) continue;
        const key = o.Key;
        found.push({
          name: basename(key),
          where: `s3://${bucket}/${key}`,
          bytes: o.Size ?? 0,
          modified: o.LastModified ?? new Date(0),
          read: async () => {
            try {
              return Buffer.from(await (await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }))).Body!.transformToByteArray());
            } catch (err) {
              throw failed(`s3://${bucket}/${key}`, err);
            }
          },
        });
      }
      token = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (token);
  } catch (err) {
    throw failed(source, err);
  }
  return found;
}

async function findArchives(source: string) {
  const list = source.startsWith("s3:") ? await s3Archives(source) : localArchives(resolve(callerDir(), source));
  return list.sort((a, b) => b.modified.getTime() - a.modified.getTime());
}

/** The kit an archive is locked to, read from its envelope before asking for any words. */
function lockedTo(buffer: Buffer, what: string) {
  let envelope: { magic?: string; kit?: { kitId: string } };
  try {
    envelope = JSON.parse(buffer.toString("utf8"));
  } catch {
    throw new CliError(`${what} isn't a Dev Tower archive.`);
  }
  if (envelope.magic !== "DTBK2") throw new CliError(`${what} isn't a Dev Tower archive.`);
  if (!envelope.kit) throw new CliError(`${what} was made before you had a Recovery Kit. Restore it from the app instead.`);
  return envelope.kit.kitId;
}

function decrypt(buffer: Buffer, words: string[]) {
  try {
    return decryptBackupWithKit(buffer, words);
  } catch (err) {
    throw new CliError(err instanceof Error ? err.message : String(err));
  }
}

function mustBeNew(path: string) {
  if (existsSync(path)) throw new CliError(`${path} already exists. Pick another name with --out.`);
  return path;
}

/** Writes a file that must not exist yet, owner-only. */
function writeNew(path: string, data: Buffer | string) {
  try {
    writeFileSync(path, data, { flag: "wx", mode: 0o600 });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") throw new CliError(`${path} already exists. Pick another name with --out.`);
    throw err;
  }
}

/**
 * `dt restore --kit <folder | file | s3://bucket/prefix>`: decrypts a backup with the
 * 24 words alone, checks its SHA-256 and writes the pg_dump file. With --to it
 * also restores it into that database, on this machine.
 */
export async function restore(opts: { source?: string; file?: string; list: boolean; out?: string; to?: string; clean: boolean }) {
  if (!opts.source) throw new CliError("Say where the backups are: dt restore --kit <folder | file | s3://bucket/prefix>");
  let archives = await findArchives(opts.source);
  if (opts.file) archives = archives.filter((a) => a.where.includes(opts.file!));
  if (!archives.length) throw new CliError(`No backups (*.dtbk.enc) ${opts.file ? `matching "${opts.file}" ` : ""}in ${opts.source}.`);

  if (opts.list) {
    archives.slice(0, 50).forEach((a, i) => say(`${String(i + 1).padStart(3)}  ${day(a.modified)}  ${mb(a.bytes).padStart(8)}  ${a.name}`));
    if (archives.length > 50) say(c.dim(`…and ${archives.length - 50} older`));
    return;
  }

  const pick = archives[0]!;
  say(`${archives.length > 1 ? `Newest of ${archives.length} backups` : "Backup"}: ${c.bold(pick.name)}  ${c.dim(`${day(pick.modified)} · ${mb(pick.bytes)}`)}`);
  if (archives.length > 1) say(c.dim("Use --list to see them all, --file <part of the name> to pick another."));
  const buffer = await pick.read();
  say(c.dim(`Locked to ${lockedTo(buffer, pick.name)}`));
  const out = mustBeNew(resolve(callerDir(), opts.out ?? pick.name.replace(ARCHIVE, ".dump")));
  // Check the target before asking for the words, so a refusal costs nothing.
  const target = opts.to ? { conn: pgConnection(opts.to), safe: redactConnectionUrl(opts.to).safeUrl } : null;
  const before = target ? await userTableCount(target.conn) : 0;
  if (target && before > 0 && !opts.clean) {
    throw new CliError(`${target.safe} already has ${tables(before)}. Add --clean to replace them, or restore into an empty database.`);
  }

  const { rawData, plaintextSha256 } = decrypt(buffer, await readKitWords());
  ok("decrypted and verified", `sha256 ${plaintextSha256.slice(0, 4)}…${plaintextSha256.slice(-4)} · ${mb(rawData.byteLength)}`);
  writeNew(out, rawData);
  ok("pg_dump file written", out);

  if (!target) {
    say(c.dim(`Restore it with: pg_restore --no-owner --no-privileges --dbname=<url> "${out}"`));
    return;
  }
  const { conn, safe } = target;
  if (before > 0) warn(`Replacing ${tables(before)} in ${safe}`);
  const args = ["--no-owner", "--no-privileges", "--single-transaction", ...(opts.clean ? ["--clean", "--if-exists"] : []), `--dbname=${conn.dbname}`, out];
  const res = await pgRun("pg_restore", args, conn.env);
  if (res.code !== 0) throw new CliError(`pg_restore failed, nothing was changed: ${res.stderr.trim().split("\n").pop()}`);
  ok(`restored into ${safe}`, tables(await userTableCount(conn)));
}

interface ExportFile {
  format?: string;
  exportedAt?: string;
  account?: { email?: string };
  workspaces?: { projects?: { secretValues?: unknown }[] }[];
  audit?: unknown;
}

/** `dt export open <file.dtx>`: decrypts an account export with the 24 words into readable JSON. */
export async function exportOpen(opts: { file?: string; out?: string }) {
  if (!opts.file) throw new CliError("Say which export to open: dt export open <devtower-export-….dtx>");
  const path = resolve(callerDir(), opts.file);
  let buffer: Buffer;
  try {
    buffer = readFileSync(path);
  } catch {
    throw new CliError(`${path} doesn't exist.`);
  }
  say(c.dim(`Locked to ${lockedTo(buffer, basename(path))}`));
  const out = mustBeNew(resolve(callerDir(), opts.out ?? path.replace(/\.dtx$/, "") + ".json"));
  const { rawData } = decrypt(buffer, await readKitWords());
  let data: ExportFile = {};
  try {
    data = JSON.parse(rawData.toString("utf8")) as ExportFile;
  } catch {
    // A backup is a gzipped dump, not JSON.
  }
  if (!data.format?.startsWith("dev-tower-export/")) throw new CliError(`${basename(path)} is a backup, not an account export. Use dt restore --kit.`);

  writeNew(out, rawData);
  const projects = (data.workspaces ?? []).flatMap((w) => w.projects ?? []);
  ok("decrypted", `${data.account?.email} · exported ${data.exportedAt?.slice(0, 10)}`);
  ok(`written to ${out}`, `${count(data.workspaces?.length ?? 0, "workspace")} · ${count(projects.length, "project")}${data.audit ? " · audit log" : ""}`);
  if (projects.some((p) => p.secretValues)) warn("This file holds secret values in plain text.", "keep it private and delete it when you're done");
}
