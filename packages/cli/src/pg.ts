import { spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { CliError } from "./out";

/** PG_BIN_DIR, else the newest PostgreSQL install on Windows, else PATH. Same rule as the server. */
function pgBinDir() {
  if (process.env.PG_BIN_DIR) return process.env.PG_BIN_DIR;
  const base = "C:\\Program Files\\PostgreSQL";
  if (process.platform !== "win32" || !existsSync(base)) return null;
  const newest = readdirSync(base)
    .filter((v) => existsSync(join(base, v, "bin", "pg_restore.exe")))
    .sort((a, b) => Number(b) - Number(a))[0];
  return newest ? join(base, newest, "bin") : null;
}

function pgBin(name: "pg_restore" | "psql") {
  const dir = pgBinDir();
  const exe = process.platform === "win32" ? `${name}.exe` : name;
  return dir ? join(dir, exe) : exe;
}

/**
 * Connection for the Postgres tools. Neon's pooler can't serve pg_restore, so use
 * the direct host; the password goes in PGPASSWORD, never on the command line.
 */
export function pgConnection(url: string) {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new CliError("--to needs a database URL like postgres://user:password@host/db.");
  }
  if (!/^postgres(ql)?:$/.test(u.protocol)) throw new CliError("--to needs a postgres:// URL.");
  if (u.hostname.endsWith(".neon.tech")) u.hostname = u.hostname.replace("-pooler.", ".");
  const password = decodeURIComponent(u.password);
  u.password = "";
  // No password in the URL: leave the caller's own PGPASSWORD or .pgpass alone.
  return { dbname: u.toString(), env: password ? { PGPASSWORD: password } : ({} as Record<string, string>) };
}

export function pgRun(name: "pg_restore" | "psql", args: string[], env: Record<string, string>) {
  return new Promise<{ code: number; stdout: string; stderr: string }>((done, fail) => {
    const child = spawn(pgBin(name), args, { env: { ...process.env, ...env }, windowsHide: true });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d: Buffer) => (stdout += d.toString()));
    child.stderr.on("data", (d: Buffer) => (stderr += d.toString()));
    child.on("error", (err: NodeJS.ErrnoException) =>
      fail(err.code === "ENOENT" ? new CliError(`${name} wasn't found. Install the PostgreSQL client tools, or set PG_BIN_DIR.`) : err),
    );
    child.on("close", (code) => done({ code: code ?? 1, stdout, stderr }));
    child.stdin.end();
  });
}

/** Tables outside the system schemas, so a restore never lands on top of real data by accident. */
export async function userTableCount(conn: ReturnType<typeof pgConnection>) {
  const res = await pgRun(
    "psql",
    ["-tAX", "-c", "select count(*) from information_schema.tables where table_schema not in ('pg_catalog','information_schema')", `--dbname=${conn.dbname}`],
    conn.env,
  );
  if (res.code !== 0) throw new CliError(`Couldn't connect to the target database: ${res.stderr.trim().split("\n").pop()}`);
  return Number(res.stdout.trim());
}
