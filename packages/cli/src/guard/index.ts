import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { call } from "../api";
import { apiUrl, callerDir, home, readCredentials, readJson, writePrivateJson } from "../config";
import { c, CliError, fail, ok, say, warn } from "../out";
import {
  addedLines,
  canAllow,
  envFileFinding,
  isAllowed,
  isEnvFile,
  PATTERNS,
  scanLines,
  vaultMatcher,
  type AllowEntry,
  type Finding,
  type GuardRules,
} from "./detect";

const HOOK_MARK = "# dt guard";
const STALE_MS = 24 * 3600_000;
const MAX_FILE_BYTES = 1024 * 1024;

function git(args: string[], cwd = callerDir()) {
  try {
    return execFileSync("git", ["-c", "core.quotePath=false", ...args], { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
  } catch (err) {
    const msg = (err as { stderr?: string }).stderr?.trim() || (err as Error).message;
    throw new CliError(/not a git repository/i.test(msg) ? "This folder isn't in a Git repository." : `git ${args[0]} failed: ${msg}`);
  }
}

const repoRoot = () => git(["rev-parse", "--show-toplevel"]).trim();
const tryGit = (args: string[], cwd?: string) => {
  try {
    return git(args, cwd);
  } catch {
    return null;
  }
};

// ---- rules: synced fingerprints, cached so the hook works offline ----

type CachedRules = GuardRules & { api: string };
const rulesFile = () => join(home(), "guard-rules.json");
const age = (rules: CachedRules) => Date.now() - Date.parse(rules.syncedAt ?? "");
const isStale = (rules: CachedRules) => !(age(rules) < STALE_MS);
function daysSince(rules: CachedRules) {
  const days = Math.floor(age(rules) / (24 * 3600_000));
  return days >= 1 ? `${days} ${days === 1 ? "day" : "days"} ago` : "at an unknown time";
}

export async function loadRules(force = false): Promise<CachedRules | null> {
  const cached = readJson<CachedRules>(rulesFile());
  const creds = readCredentials();
  const fresh = cached && cached.api === apiUrl() && !isStale(cached);
  if (!creds || (fresh && !force)) return cached && cached.api === apiUrl() ? cached : null;
  try {
    const res = await call<GuardRules>("/api/cli/guard/rules", { timeoutMs: force ? 15_000 : 2_000 });
    if (!res.ok) return cached;
    const rules: CachedRules = { ...res.data, api: apiUrl(), syncedAt: new Date().toISOString() };
    writePrivateJson(rulesFile(), rules);
    return rules;
  } catch (err) {
    if (force) throw err;
    return cached; // Offline: use what we have.
  }
}

// ---- allow list: per repo, inside .git so it's never committed ----

const allowFile = (root: string) => join(git(["rev-parse", "--absolute-git-dir"], root).trim(), "dt-guard", "allow.json");
const readAllow = (root: string) => readJson<AllowEntry[]>(allowFile(root)) ?? [];

// ---- checks ----

const staged = (root: string, file: string) => tryGit(["show", `:${file}`], root);

async function checkStaged(root: string) {
  const files = git(["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"], root).split("\0").filter(Boolean);
  const rules = await loadRules();
  const match = vaultMatcher(rules);
  const findings: Finding[] = [];
  const diff = files.length ? git(["diff", "--cached", "-U0", "--no-color", "--no-ext-diff", "--diff-filter=ACMR"], root) : "";
  const added = addedLines(diff);
  for (const file of files) {
    if (isEnvFile(file)) {
      findings.push(envFileFinding(file, staged(root, file) ?? "", match));
      continue;
    }
    findings.push(...scanLines(file, added.get(file) ?? [], match));
  }
  return { files, findings, rules };
}

export async function checkTracked(root: string) {
  const files = git(["ls-files", "-z"], root).split("\0").filter(Boolean);
  const rules = await loadRules();
  const match = vaultMatcher(rules);
  const findings: Finding[] = [];
  for (const file of files) {
    let content: string;
    try {
      const buf = readFileSync(join(root, file));
      if (buf.length > MAX_FILE_BYTES || buf.includes(0)) continue;
      content = buf.toString("utf8");
    } catch {
      continue;
    }
    if (isEnvFile(file)) findings.push(envFileFinding(file, content, match));
    else findings.push(...scanLines(file, content.split("\n").map((text, i) => ({ n: i + 1, text: text.replace(/\r$/, "") })), match));
  }
  return { files, findings, rules };
}

function describe(f: Finding, root: string) {
  if (f.kind === "env-file") {
    const ignored = tryGit(["check-ignore", "-q", "--no-index", f.file], root) !== null;
    const parts = [ignored ? "ignored, but added with --force" : "not in .gitignore"];
    if (f.vaultValues) parts.push(`holds ${f.vaultValues} ${f.vaultValues === 1 ? "value" : "values"} from your vault`);
    return parts.join(" · ");
  }
  if (f.kind === "vault") {
    const where = f.hits!.map((h) => `${h.environment} · ${h.project}`).join(", ");
    return `matches ${c.vault(f.rule)} ${c.dim("[REDACTED]")} (${where})`;
  }
  return `looks like ${PATTERNS.find((p) => p.id === f.rule)?.name ?? f.rule}  ${c.dim("Not in your vault, so it may be a test value.")}`;
}

const at = (f: Finding) => (f.line ? `${f.file}:${f.line}` : f.file);

/** Prints the verdict in the Tool-Guard board's words. Returns true when the commit may go ahead. */
function report(root: string, result: { files: string[]; findings: Finding[]; rules: CachedRules | null }, ms: number, what: string) {
  const allow = readAllow(root);
  const open = result.findings.filter((f) => !isAllowed(f, allow));
  const skipped = result.findings.length - open.length;
  if (!result.rules) say(c.dim("dt guard: key formats only. Run dt login, then dt guard install, to also catch your real vault values."));
  // The last sync didn't get through. The commit goes on, but "clean" must not hide it.
  else if (isStale(result.rules)) warn(`dt guard: vault values last synced ${daysSince(result.rules)}, so newer ones aren't checked`, "run dt guard install to sync now");
  if (!open.length) {
    ok(`dt guard: clean`, `${result.files.length} ${result.files.length === 1 ? "file" : "files"} · ${ms} ms${skipped ? ` · ${skipped} allowed` : ""}`);
    return true;
  }
  const hard = open.some((f) => !canAllow(f));
  if (hard) fail(c.err(`dt guard blocked this ${what}`));
  else warn(`dt guard: ${open.length === 1 ? `${at(open[0]!)} ${describe(open[0]!, root).split("  ")[0]}` : `${open.length} possible keys`}`);
  for (const f of open) {
    say(`  ${c.bold(at(f))}`);
    say(`    ${describe(f, root)}`);
  }
  say();
  if (open.some((f) => f.kind !== "pattern")) say(`  Fix:  ${c.bold("dt guard fix")}  ${c.dim("ignores env files, shows where to use process.env")}`);
  const allowable = open.find(canAllow);
  if (allowable) say(`  Skip: ${c.bold(`dt guard allow ${at(allowable)} --reason "…"`)}  ${c.dim("needs a reason; logged to project History")}`);
  return false;
}

// ---- commands ----

/** `dt guard install`: adds the pre-commit hook to this repo and syncs your vault fingerprints. */
export async function install() {
  const root = repoRoot();
  const hooks = resolve(callerDir(), git(["rev-parse", "--git-path", "hooks"]).trim());
  const hook = join(hooks, "pre-commit");
  const node = process.execPath.replace(/\\/g, "/");
  const script = resolve(process.argv[1]!).replace(/\\/g, "/");
  const line = `exec "${node}" "${script}" guard run`;
  if (existsSync(hook) && !readFileSync(hook, "utf8").includes(HOOK_MARK)) {
    throw new CliError(`This repo already has a pre-commit hook (${hook}). Add this line to it yourself:\n  "${node}" "${script}" guard run || exit 1`);
  }
  mkdirSync(hooks, { recursive: true });
  writeFileSync(hook, `#!/bin/sh\n${HOOK_MARK}: added by \`dt guard install\`. Delete this file to turn it off.\n${line}\n`, { mode: 0o755 });
  ok("pre-commit hook added", hook.replace(/\\/g, "/").replace(`${root}/`, ""));

  if (!readCredentials()) {
    warn("Not signed in: checks key formats only", "run dt login, then dt guard install again for your vault values");
  } else {
    const rules = await loadRules(true);
    ok("rules synced from Dev Tower", `${PATTERNS.length} secret formats · ${rules?.fingerprints.length ?? 0} vault fingerprints`);
  }
  say(c.dim("Runs locally on staged files. Nothing is uploaded."));
}

/** `dt guard run`: what the hook calls. Checks only what's staged. */
export async function run() {
  const t0 = performance.now();
  const root = repoRoot();
  const result = await checkStaged(root);
  if (!result.files.length) return;
  if (!report(root, result, Math.round(performance.now() - t0), "commit")) process.exitCode = 1;
}

/** `dt guard ci`: the same rules over every tracked file, for CI. */
export async function ci() {
  const t0 = performance.now();
  const root = repoRoot();
  if (!report(root, await checkTracked(root), Math.round(performance.now() - t0), "build")) process.exitCode = 1;
}

/** `dt guard fix`: ignores and unstages env files; shows where code should read process.env. Never edits your code. */
export async function fix() {
  const root = repoRoot();
  const { findings } = await checkStaged(root);
  const open = findings.filter((f) => !isAllowed(f, readAllow(root)));
  if (!open.length) return ok("Nothing to fix", "dt guard finds nothing in what's staged");

  const gitignore = join(root, ".gitignore");
  let ignoreText = existsSync(gitignore) ? readFileSync(gitignore, "utf8") : "";
  for (const f of open.filter((f) => f.kind === "env-file")) {
    const rule = /\.local$/.test(f.file) ? ".env*.local" : f.file.split("/").pop()!;
    if (!ignoreText.split(/\r?\n/).some((l) => l.trim() === rule)) {
      ignoreText += `${ignoreText && !ignoreText.endsWith("\n") ? "\n" : ""}${rule}\n`;
      writeFileSync(gitignore, ignoreText);
      ok(`added ${rule} to .gitignore`);
    }
    git(["rm", "--cached", "-q", "--", f.file], root);
    ok(`unstaged ${f.file}`, "the file stays on disk");
  }
  if (open.some((f) => f.kind === "env-file")) git(["add", "--", ".gitignore"], root);

  const code = open.filter((f) => f.kind !== "env-file");
  if (code.length) {
    say();
    say("Move these values out of the code, then commit again:");
    for (const f of code) {
      const name = f.kind === "vault" ? f.rule : "YOUR_KEY_NAME";
      say(`  ${c.bold(at(f))}  "${f.preview}" → ${c.ok(`process.env.${name}`)}`);
    }
    say(c.dim("Put the value in .env.local (ignored) and read it from process.env. dt guard doesn't edit your code."));
    process.exitCode = 1;
  }
}

/** `dt guard allow <file:line> --reason "…"`: skips one format match. Real vault values can't be allowed. */
export async function allowFinding(spec: string | undefined, reason: string | undefined) {
  const m = spec ? /^(.+?)(?::(\d+))?$/.exec(spec) : null;
  if (!m) throw new CliError('Say what to allow: dt guard allow <file>:<line> --reason "why"');
  if (!reason || reason.trim().length < 3) throw new CliError('Give a reason: dt guard allow <file>:<line> --reason "Stripe docs test key"');
  const root = repoRoot();
  const file = m[1]!.replace(/\\/g, "/").replace(/^\.\//, "");
  const content = staged(root, file) ?? (existsSync(join(root, file)) ? readFileSync(join(root, file), "utf8") : null);
  if (content === null) throw new CliError(`${file} isn't in this repo.`);
  const match = vaultMatcher(await loadRules());

  let finding: Finding | undefined;
  if (isEnvFile(file)) finding = envFileFinding(file, content, match);
  else {
    const n = Number(m[2]);
    const text = content.split("\n")[n - 1];
    if (!n || text === undefined) throw new CliError(`Give the line number dt guard printed, like ${file}:14.`);
    finding = scanLines(file, [{ n, text: text.replace(/\r$/, "") }], match)[0];
  }
  if (!finding) throw new CliError(`Nothing on ${spec} needs allowing.`);
  if (!canAllow(finding)) {
    throw new CliError(
      finding.kind === "vault"
        ? `That's ${finding.rule} from your vault. A real value can't be allowed: run dt guard fix to see how to move it out.`
        : `${file} holds values from your vault. Run dt guard fix to ignore it instead.`,
    );
  }

  const entries = readAllow(root).filter((a) => !(a.file === finding.file && a.rule === finding.rule && a.lineHash === finding.lineHash));
  entries.push({ file: finding.file, rule: finding.rule, lineHash: finding.lineHash, reason: reason.trim(), at: new Date().toISOString() });
  const target = allowFile(root);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, JSON.stringify(entries, null, 2));

  const logged = readCredentials()
    ? await call<{ recorded?: boolean; project?: string }>("/api/cli/guard/allow", {
        body: { repoPath: root, file: finding.file, line: finding.line ?? 1, rule: finding.rule, reason: reason.trim() },
      }).catch(() => null)
    : null;
  if (logged?.ok && logged.data.recorded) ok("allowed", `recorded in ${logged.data.project} History · re-checked if the line changes`);
  else ok("allowed here", `not in History: ${readCredentials() ? "this repo isn't in Dev Tower yet (run dt scan)" : "you're not signed in"} · re-checked if the line changes`);
}
