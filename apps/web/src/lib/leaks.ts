import "server-only";

import { decryptSecret } from "@dev-tower/core";
import { Client } from "pg";
import prisma from "./db";

/**
 * Leak response. Every secret in the project is treated as exposed (the web
 * app can't read Git history). Each goes rotate → update → verify, where
 * verify calls the provider with the leaked value and expects a rejection.
 */

const ENVS = ["local", "preview", "production"];
const TIMEOUT_MS = 8000;

/** A value is a secret when the scan had to redact it (keys, tokens, URLs with credentials). */
export function isSecret(redactedView: string) {
  return redactedView.includes("[REDACTED");
}

/** The open incident for a project, created with every secret's current values on first visit. */
export async function openIncident(projectId: string) {
  const findOpen = (db: Pick<typeof prisma, "leakIncident">) =>
    db.leakIncident.findFirst({ where: { projectId, status: "OPEN" }, include: { keys: true } });
  const open = await findOpen(prisma);
  if (open) return open;

  const secrets = await prisma.encryptedSecret.findMany({
    where: { environment: { projectId, name: { in: ENVS } } },
    orderBy: { key: "asc" },
  });
  const byKey = new Map<string, { vals: string[]; hashes: string[] }>();
  for (const s of secrets.filter((s) => isSecret(s.redactedView))) {
    const entry = byKey.get(s.key) ?? { vals: [], hashes: [] };
    if (!entry.hashes.includes(s.valueHash)) {
      entry.vals.push(s.encryptedVal);
      entry.hashes.push(s.valueHash);
    }
    byKey.set(s.key, entry);
  }
  // Two visits at once must share one incident: the project's row is the lock, so the second waits and finds the first's.
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`select id from dt_project where id = ${projectId} for update`;
    return (
      (await findOpen(tx)) ??
      tx.leakIncident.create({
        data: {
          projectId,
          keys: { create: [...byKey].map(([key, v]) => ({ key, leakedVals: v.vals, leakedHashes: v.hashes })) },
        },
        include: { keys: true },
      })
    );
  });
}

// ---------------------------------------------------------------- where to rotate

const CONSOLES: [RegExp, string, string][] = [
  [/^STRIPE/, "Stripe", "https://dashboard.stripe.com/apikeys"],
  [/^OPENAI/, "OpenAI", "https://platform.openai.com/api-keys"],
  [/^RESEND/, "Resend", "https://resend.com/api-keys"],
  [/^SUPABASE/, "Supabase", "https://supabase.com/dashboard/projects"],
  [/^UPSTASH/, "Upstash", "https://console.upstash.com"],
  [/^(GITHUB|GH)_/, "GitHub", "https://github.com/settings/tokens"],
  [/^(CLOUDFLARE|CF|R2)_/, "Cloudflare", "https://dash.cloudflare.com/profile/api-tokens"],
  [/^VERCEL/, "Vercel", "https://vercel.com/account/tokens"],
  [/^SENTRY/, "Sentry", "https://sentry.io/settings/account/api/auth-tokens/"],
  [/^ANTHROPIC/, "Anthropic", "https://console.anthropic.com/settings/keys"],
];
const HOSTS: [RegExp, string, string][] = [
  [/neon\.tech/, "Neon", "https://console.neon.tech"],
  [/supabase\.(co|com)/, "Supabase", "https://supabase.com/dashboard/projects"],
  [/upstash\.io/, "Upstash", "https://console.upstash.com"],
];

/** Where to make a new key: from the key's name, or the host in its redacted URL. */
export function consoleFor(key: string, redactedView: string): { name: string; url: string } | null {
  const hit = CONSOLES.find(([re]) => re.test(key)) ?? HOSTS.find(([re]) => re.test(redactedView));
  return hit ? { name: hit[1], url: hit[2] } : null;
}

// ---------------------------------------------------------------- is the old key dead?

export type CheckResult = { result: "dead" | "alive" | "unknown"; detail: string };

async function httpCheck(name: string, url: string, value: string, deadWhen: (status: number, body: { name?: string }) => boolean): Promise<CheckResult> {
  try {
    const res = await fetch(url, { headers: { authorization: `Bearer ${value}` }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const body = (await res.json().catch(() => ({}))) as { name?: string };
    return deadWhen(res.status, body)
      ? { result: "dead", detail: `old key rejected by ${name} (${res.status})` }
      : { result: "alive", detail: `${name} still accepts the old key (${res.status})` };
  } catch {
    return { result: "unknown", detail: `${name} didn't answer, so the old key couldn't be tested` };
  }
}

async function postgresCheck(value: string): Promise<CheckResult> {
  const client = new Client({ connectionString: value, connectionTimeoutMillis: TIMEOUT_MS });
  try {
    await client.connect();
    return { result: "alive", detail: "the database still accepts the old password" };
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === "28P01" || code === "28000") return { result: "dead", detail: "old password rejected by the database" };
    return { result: "unknown", detail: "couldn't reach the database to test the old password" };
  } finally {
    await client.end().catch(() => {});
  }
}

/** Tests one leaked value with the provider it belongs to, when that can be done with the value alone. */
function checkValue(value: string): Promise<CheckResult> {
  const v = value.trim();
  if (/^postgres(ql)?:\/\//.test(v)) return postgresCheck(v);
  if (/^(sk|rk)_(live|test)_/.test(v)) return httpCheck("Stripe", "https://api.stripe.com/v1/balance", v, (s) => s === 401);
  if (/^sk-/.test(v)) return httpCheck("OpenAI", "https://api.openai.com/v1/models", v, (s) => s === 401);
  if (/^re_/.test(v)) {
    // A send-only key answers 401 "restricted_api_key": it's alive.
    return httpCheck("Resend", "https://api.resend.com/domains", v, (s, b) => (s === 400 || s === 401) && b.name !== "restricted_api_key");
  }
  return Promise.resolve({ result: "unknown", detail: "Dev Tower can't test this kind of key; confirm you revoked it" });
}

/** Dead only when every leaked value is rejected. */
export async function checkLeaked(encryptedVals: string[]): Promise<CheckResult> {
  const masterKey = process.env.VAULT_MASTER_KEY!;
  const results = await Promise.all(encryptedVals.map((e) => checkValue(decryptSecret(e, masterKey))));
  return results.find((r) => r.result === "alive") ?? results.find((r) => r.result === "unknown") ?? results[0] ?? { result: "unknown", detail: "nothing to test" };
}
