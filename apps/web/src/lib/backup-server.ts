import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * The site and the backup server, when they're two machines. The site (on
 * Vercel) has no pg_dump and stops soon after each response, so with
 * BACKUP_SERVER_URL set it hands the work to a server built with BACKUP_ONLY=1.
 * Both hold BACKUP_SERVER_SECRET, which signs every request.
 * Without BACKUP_SERVER_URL one server does everything.
 */

export interface Work {
  /** final: a shut down's last backup, then a drill of it. */
  kind: "backups" | "final" | "drill" | "restore";
  /** Backup runs, or the one drill or restore; each already has its RUNNING row. */
  ids: string[];
  /** Who asked; final only. */
  userId?: string;
}

export interface BackupServer {
  /** False when it's another machine that doesn't answer. */
  reachable: boolean;
  /** pg_dump's version, or null when it isn't installed there. */
  tools: string | null;
  /** It has somewhere to restore drills into. */
  canDrill: boolean;
}

export const BACKUP_API = "/api/backup-server";
/** A signature is good for this long, clocks included. */
const FRESH_MS = 60_000;

export const backupServerUrl = () => process.env.BACKUP_SERVER_URL || null;

function sign(method: string, at: number, body: string) {
  return createHmac("sha256", process.env.BACKUP_SERVER_SECRET!).update(`${method}\n${at}\n${body}`).digest();
}

/** Site side. `at` is when it was sent: the server won't start work that changed since. */
export function askBackupServer(method: "GET" | "POST", at: number, body = "") {
  return fetch(new URL(BACKUP_API, backupServerUrl()!), {
    method,
    headers: { "content-type": "application/json", "x-dt-at": String(at), "x-dt-signature": sign(method, at, body).toString("hex") },
    ...(method === "POST" && { body }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(method === "GET" ? 4_000 : 10_000),
  });
}

/** Server side: when the request was sent, or null if this site didn't sign it just now. */
export function signedAt(request: Request, body = "") {
  const at = Number(request.headers.get("x-dt-at"));
  if (!process.env.BACKUP_SERVER_SECRET || !Number.isSafeInteger(at) || Math.abs(Date.now() - at) > FRESH_MS) return null;
  const given = Buffer.from(request.headers.get("x-dt-signature") ?? "", "hex");
  const right = sign(request.method, at, body);
  return given.length === right.length && timingSafeEqual(given, right) ? at : null;
}
