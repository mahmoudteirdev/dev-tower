import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * On Vercel a function gets 5 minutes, work after the response included. So each
 * backup, drill or restore runs in a function of its own: the site calls itself,
 * signed, once per piece of work. Anywhere else it all runs in the one server.
 */

export interface Work {
  /** final: a shut down's last backup, then a drill of it. */
  kind: "backup" | "final" | "drill" | "restore";
  /** The backup run, or the drill or restore; its RUNNING row already exists. */
  id: string;
  /** Who asked; final only. */
  userId?: string;
}

/** A signature is good for this long. */
const FRESH_MS = 60_000;

function sign(at: number, body: string) {
  return createHmac("sha256", process.env.BETTER_AUTH_SECRET!).update(`backup-work\n${at}\n${body}`).digest();
}

/** `at` is when it was sent: work that changed since isn't started. */
export function sendWork(work: Work, at: number) {
  const body = JSON.stringify(work);
  return fetch(new URL("/api/backup-work", process.env.BETTER_AUTH_URL), {
    method: "POST",
    headers: { "content-type": "application/json", "x-dt-at": String(at), "x-dt-signature": sign(at, body).toString("hex") },
    body,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
}

/** When the request was sent, or null if this site didn't sign it just now. */
export function signedAt(request: Request, body: string) {
  const at = Number(request.headers.get("x-dt-at"));
  if (!process.env.BETTER_AUTH_SECRET || !Number.isSafeInteger(at) || Math.abs(Date.now() - at) > FRESH_MS) return null;
  const given = Buffer.from(request.headers.get("x-dt-signature") ?? "", "hex");
  const right = sign(at, body);
  return given.length === right.length && timingSafeEqual(given, right) ? at : null;
}
