import "server-only";

import { createHmac, randomBytes, randomInt } from "node:crypto";
import { decryptSecret, MIN_KNOWN_SECRET_LENGTH, sha256Hex } from "@dev-tower/core";
import prisma from "./db";
import { visibleTo } from "./members";

/** How long a `dt login` code stays valid, and how often the CLI may poll. */
export const CLI_LOGIN_MINUTES = 10;
export const CLI_POLL_SECONDS = 2;
/** CLI tokens last 90 days; `dt login` again to renew. */
export const CLI_TOKEN_DAYS = 90;
export const CLI_SCOPES = ["scan", "env.diff", "backups"];

// Consonants only: no vowels means no accidental words, and no 0/O or 1/I mix-ups.
const ALPHABET = "BCDFGHJKLMNPQRSTVWXZ";

/** A code people read off a terminal and compare on the web, like WDJB-MJHT. */
export function newUserCode() {
  const pick = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `${pick()}-${pick()}`;
}

/** Accepts "wdjb mjht", "WDJBMJHT" or "WDJB-MJHT". */
export function normalizeUserCode(input: string) {
  const raw = input.toUpperCase().replace(/[^A-Z]/g, "");
  return raw.length === 8 ? `${raw.slice(0, 4)}-${raw.slice(4)}` : null;
}

export function newDeviceCode() {
  const code = randomBytes(32).toString("base64url");
  return { code, hash: sha256Hex(code) };
}

export function newCliToken() {
  const token = `dtw_cli_${randomBytes(24).toString("base64url")}`;
  return { token, hash: sha256Hex(token) };
}

export function requestIp(headers: Headers) {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || null;
}

/**
 * Per-user salt for `dt guard`. The CLI gets salted fingerprints of vault
 * values, never the values: it hashes candidate strings from staged files with
 * the same salt and compares. Derived from the vault key, so nothing to store.
 */
function guardSalt(userId: string) {
  const masterKey = process.env.VAULT_MASTER_KEY;
  if (!masterKey) throw new Error("VAULT_MASTER_KEY isn't set on the server.");
  return createHmac("sha256", masterKey).update(`dt-guard:${userId}`).digest("hex");
}

export interface GuardFingerprint {
  /** HMAC-SHA256(salt, value), hex. */
  f: string;
  key: string;
  project: string;
  environment: string;
}

/** Fingerprints of every vault value the user can use (Developer and up), for `dt guard`. */
export async function guardRulesFor(userId: string) {
  const salt = guardSalt(userId);
  const masterKey = process.env.VAULT_MASTER_KEY!;
  const secrets = await prisma.encryptedSecret.findMany({
    where: { environment: { project: { ...visibleTo(userId, "DEVELOPER"), archivedAt: null } } },
    select: { key: true, encryptedVal: true, environment: { select: { name: true, project: { select: { slug: true } } } } },
  });
  const fingerprints: GuardFingerprint[] = [];
  for (const s of secrets) {
    const value = decryptSecret(s.encryptedVal, masterKey);
    if (value.length < MIN_KNOWN_SECRET_LENGTH) continue;
    fingerprints.push({
      f: createHmac("sha256", salt).update(value).digest("hex"),
      key: s.key,
      project: s.environment.project.slug,
      environment: s.environment.name,
    });
  }
  return { salt, minLength: MIN_KNOWN_SECRET_LENGTH, fingerprints };
}
