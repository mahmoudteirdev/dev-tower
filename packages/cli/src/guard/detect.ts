import { createHash, createHmac } from "node:crypto";
import { basename } from "node:path";

/** What `dt guard install` syncs from your account: salted fingerprints of vault values, never values. */
export interface GuardRules {
  salt: string;
  minLength: number;
  fingerprints: { f: string; key: string; project: string; environment: string }[];
  syncedAt?: string;
}

export type VaultHit = GuardRules["fingerprints"][number];

export interface Finding {
  file: string;
  /** 1-based; absent for whole-file findings (an env file being committed). */
  line?: number;
  rule: string;
  /** vault: a real value from your vault (can't be allowed). pattern: looks like a key. env-file: an env file. */
  kind: "vault" | "pattern" | "env-file";
  hits?: VaultHit[];
  /** Start of the matched text, for fix hints: "sk_live_…". Never the whole value. */
  preview?: string;
  /** How many vault values an env file holds. */
  vaultValues?: number;
  /** sha256 of the line, so an allow is re-checked when that line changes. */
  lineHash: string;
}

/** Well-known secret formats. Vault fingerprints catch your real keys whatever their format. */
export const PATTERNS: { id: string; name: string; re: RegExp }[] = [
  { id: "private-key", name: "a private key", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { id: "stripe-key", name: "a Stripe key", re: /\b[rs]k_(?:live|test)_[A-Za-z0-9]{16,}\b/ },
  { id: "stripe-webhook", name: "a Stripe webhook secret", re: /\bwhsec_[A-Za-z0-9]{20,}\b/ },
  { id: "github-token", name: "a GitHub token", re: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b/ },
  { id: "aws-access-key", name: "an AWS access key", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { id: "google-api-key", name: "a Google API key", re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { id: "slack-token", name: "a Slack token", re: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/ },
  { id: "anthropic-key", name: "an Anthropic key", re: /\bsk-ant-[A-Za-z0-9_-]{20,}/ },
  { id: "openai-key", name: "an OpenAI key", re: /\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}/ },
  { id: "neon-password", name: "a Neon password", re: /\bnpg_[A-Za-z0-9]{10,}\b/ },
  { id: "resend-key", name: "a Resend key", re: /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{8,}\b/ },
  {
    id: "connection-url",
    name: "a connection URL with a password",
    // user:password@ with a real-looking password: not a ${VAR}, <placeholder> or "password".
    re: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|rediss?|amqps?):\/\/[^\s:@/]+:(?!\$\{|<|password@|pass@|\*+@)[^\s@/]{3,}@/i,
  },
];

const SPLIT = /[\s"'`,;()[\]{}<>|]+/;

/** Strings in a line that could be a whole vault value: tokens, plus the value side of KEY=value. */
export function candidates(line: string, minLength: number): string[] {
  const out = new Set<string>();
  const add = (t: string) => t.length >= minLength && out.add(t);
  for (const raw of line.split(SPLIT)) {
    add(raw);
    add(raw.replace(/[.,:;]+$/, ""));
    const eq = raw.indexOf("=");
    if (eq > 0) add(raw.slice(eq + 1));
    const colon = raw.indexOf(":");
    if (colon > 0 && !raw.includes("://")) add(raw.slice(colon + 1));
  }
  return [...out];
}

/** Looks up vault values by salted fingerprint. Without synced rules it finds nothing. */
export function vaultMatcher(rules: GuardRules | null) {
  if (!rules) return () => null;
  const byHash = new Map<string, VaultHit[]>();
  for (const f of rules.fingerprints) byHash.set(f.f, [...(byHash.get(f.f) ?? []), f]);
  return (line: string): { value: string; hits: VaultHit[] } | null => {
    for (const value of candidates(line, rules.minLength)) {
      const hits = byHash.get(createHmac("sha256", rules.salt).update(value).digest("hex"));
      if (hits) return { value, hits };
    }
    return null;
  };
}

export const lineHash = (text: string) => createHash("sha256").update(text.trim()).digest("hex");
export const preview = (value: string) => `${value.slice(0, Math.max(3, Math.min(8, Math.floor(value.length / 4))))}…`;

/** .env, .env.local, .env.production… but not .env.example and friends. */
export function isEnvFile(path: string) {
  const name = basename(path);
  return /^\.env(\..+)?$/.test(name) && !/\.(example|sample|template|defaults?)$/.test(name);
}

/** Checks lines of one file. Vault matches win over format matches on the same line. */
export function scanLines(file: string, lines: { n: number; text: string }[], matchVault: ReturnType<typeof vaultMatcher>): Finding[] {
  const findings: Finding[] = [];
  for (const { n, text } of lines) {
    const vault = matchVault(text);
    if (vault) {
      findings.push({ file, line: n, rule: vault.hits[0]!.key, kind: "vault", hits: vault.hits, preview: preview(vault.value), lineHash: lineHash(text) });
      continue;
    }
    for (const p of PATTERNS) {
      const m = p.re.exec(text);
      if (m) {
        findings.push({ file, line: n, rule: p.id, kind: "pattern", preview: preview(m[0]), lineHash: lineHash(text) });
        break;
      }
    }
  }
  return findings;
}

/** An env file about to be committed, with how many of its values are in your vault. */
export function envFileFinding(file: string, content: string, matchVault: ReturnType<typeof vaultMatcher>): Finding {
  const vaultValues = content.split(/\r?\n/).filter((l) => !l.trim().startsWith("#") && matchVault(l)).length;
  return { file, rule: "env-file", kind: "env-file", vaultValues, lineHash: lineHash(`env-file:${file}`) };
}

export interface AllowEntry {
  file: string;
  rule: string;
  lineHash: string;
  reason: string;
  at: string;
}

/** Allowed when the same rule matched the same line text in the same file; a changed line is checked again. */
export const isAllowed = (f: Finding, allow: AllowEntry[]) => allow.some((a) => a.file === f.file && a.rule === f.rule && a.lineHash === f.lineHash);

/** Real vault values and env files holding them can't be allowed: fix them instead. */
export const canAllow = (f: Finding) => f.kind === "pattern" || (f.kind === "env-file" && !f.vaultValues);

/** Parses `git diff --cached -U0` into the added lines of each file, with their new line numbers. */
export function addedLines(diff: string): Map<string, { n: number; text: string }[]> {
  const files = new Map<string, { n: number; text: string }[]>();
  let file: string | null = null;
  let header = false;
  let n = 0;
  for (const line of diff.split("\n")) {
    if (line.startsWith("diff --git ")) {
      header = true;
      file = null;
    } else if (line.startsWith("@@")) {
      header = false;
      n = Number(/\+(\d+)/.exec(line)?.[1] ?? 0);
    } else if (header) {
      // Only header lines name the file; an added line can also start with "+++".
      if (line.startsWith("+++ ")) {
        file = line === "+++ /dev/null" ? null : line.slice(6);
        if (file && !files.has(file)) files.set(file, []);
      }
    } else if (file && line.startsWith("+")) {
      files.get(file)!.push({ n, text: line.slice(1).replace(/\r$/, "") });
      n++;
    }
  }
  return files;
}
