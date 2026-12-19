import { execFileSync, spawn } from "node:child_process";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { callerDir } from "./config";
import { checkTracked, loadRules } from "./guard";
import { isEnvFile, PATTERNS, vaultMatcher, type VaultHit } from "./guard/detect";
import { c, CliError, fail, ok, say, warn } from "./out";

export interface Commit {
  sha: string;
  date: string;
  subject: string;
}

export interface AddedLine {
  commit: Commit;
  file: string;
  line: number;
  text: string;
}

const MARK = "@@dt-commit ";

/**
 * Reads `git log -p -U0 --format=@@dt-commit %H %aI %s` one line at a time and
 * calls back with every added line and every file a commit touched.
 */
export function historyParser(onLine: (a: AddedLine) => void, onFile: (commit: Commit, file: string) => void) {
  let commit: Commit | null = null;
  let file: string | null = null;
  let header = false;
  let n = 0;
  return (raw: string) => {
    const line = raw.replace(/\r$/, "");
    if (line.startsWith(MARK)) {
      const [sha = "", date = "", ...subject] = line.slice(MARK.length).split(" ");
      commit = { sha, date, subject: subject.join(" ") };
      file = null;
      header = false;
    } else if (line.startsWith("diff --git ")) {
      header = true;
      file = null;
    } else if (line.startsWith("@@") && !line.startsWith(MARK)) {
      header = false;
      n = Number(/\+(\d+)/.exec(line)?.[1] ?? 0);
    } else if (header) {
      if (line.startsWith("+++ ") && line !== "+++ /dev/null" && commit) {
        file = line.slice(6);
        onFile(commit, file);
      }
    } else if (commit && file && line.startsWith("+")) {
      onLine({ commit, file, line: n, text: line.slice(1) });
      n++;
    }
  };
}

interface KeyLeak {
  hit: VaultHit;
  first: AddedLine;
  commits: Set<string>;
}

const short = (sha: string) => sha.slice(0, 7);

/**
 * `dt leak scan [path]`: looks through every commit on every branch for your
 * vault values (by salted fingerprint) and well-known key formats. Report only:
 * it shows where each key went, never the value, and changes nothing.
 */
export async function leakScan(opts: { path?: string }) {
  const dir = resolve(callerDir(), opts.path ?? ".");
  let root: string;
  try {
    root = execFileSync("git", ["-C", dir, "rev-parse", "--show-toplevel"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    throw new CliError(`${dir} isn't in a Git repository.`);
  }
  // Fresh fingerprints, so a key added today counts; the cached copy when offline.
  const rules = await loadRules(true).catch(() => loadRules());
  if (!rules) warn("Not signed in: checking key formats only", "run dt login to also find your real vault values");
  const match = vaultMatcher(rules);
  const total = execFileSync("git", ["-C", root, "rev-list", "--all", "--count"], { encoding: "utf8" }).trim();
  say(c.dim(`dt leak scan · ${root} · ${total} commits on all branches`));

  const keys = new Map<string, KeyLeak>();
  const formats = new Map<string, AddedLine & { rule: string }>();
  const envFiles = new Map<string, Commit>();
  const feed = historyParser(
    (a) => {
      const v = match(a.text);
      if (v) {
        for (const hit of v.hits) {
          const id = `${hit.key}|${hit.project}|${hit.environment}`;
          const k = keys.get(id) ?? { hit, first: a, commits: new Set<string>() };
          k.commits.add(a.commit.sha);
          keys.set(id, k);
        }
        return;
      }
      const p = PATTERNS.find((p) => p.re.test(a.text));
      const id = `${a.file}|${p?.id}`;
      if (p && !formats.has(id)) formats.set(id, { ...a, rule: p.name });
    },
    (commit, file) => {
      if (isEnvFile(file) && !envFiles.has(file)) envFiles.set(file, commit);
    },
  );

  // Oldest first, so "first added" is the commit that leaked it.
  const git = spawn("git", ["-C", root, "-c", "core.quotePath=false", "log", "--all", "--reverse", "-p", "-U0", "--no-color", "--no-ext-diff", "--no-renames", `--format=${MARK}%H %aI %s`], {
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  let stderr = "";
  git.stderr.on("data", (d: Buffer) => (stderr += d.toString()));
  for await (const line of createInterface({ input: git.stdout, crlfDelay: Infinity })) feed(line);
  const code = await new Promise<number>((done) => git.on("close", (c) => done(c ?? 1)));
  if (code !== 0) throw new CliError(`git log failed: ${stderr.trim().split("\n").pop()}`);

  // Where each leak went: pushed to a remote branch, and still in the files you have now.
  const pushedTo = (sha: string) =>
    execFileSync("git", ["-C", root, "branch", "-r", "--contains", sha], { encoding: "utf8" })
      .split("\n")
      .map((b) => b.trim())
      .filter((b) => b && !b.includes("->"));
  const current = keys.size ? (await checkTracked(root)).findings.filter((f) => f.kind === "vault") : [];

  say();
  if (!rules) {
    warn("Vault values not checked", "only key formats and env files below");
  } else if (!keys.size) {
    ok("Nothing from your vault is in Git history", `${rules.fingerprints.length} vault values checked`);
  } else {
    fail(c.err(`${keys.size} vault ${keys.size === 1 ? "value is" : "values are"} in Git history`));
    for (const k of keys.values()) {
      const { first } = k;
      const remotes = pushedTo(first.commit.sha);
      const still = current.find((f) => f.hits?.some((h) => h.key === k.hit.key && h.project === k.hit.project && h.environment === k.hit.environment));
      say(`  ${c.vault(c.bold(k.hit.key))} ${c.dim(`(${k.hit.environment} · ${k.hit.project})`)}`);
      say(`    first added ${first.commit.date.slice(0, 10)} in ${short(first.commit.sha)} "${first.commit.subject}" · ${first.file}:${first.line}`);
      say(
        `    in ${k.commits.size} ${k.commits.size === 1 ? "commit" : "commits"} · ${remotes.length ? c.err(`pushed: ${remotes.slice(0, 3).join(", ")}`) : "not pushed"} · ${still ? `still in ${still.file}:${still.line}` : "not in your current files"}`,
      );
    }
  }
  if (envFiles.size) {
    say();
    warn(`${envFiles.size} env ${envFiles.size === 1 ? "file was" : "files were"} committed`);
    for (const [file, commit] of envFiles) say(`  ${file}  ${c.dim(`first in ${short(commit.sha)} · ${commit.date.slice(0, 10)}`)}`);
  }
  if (formats.size) {
    say();
    warn(`${formats.size} possible ${formats.size === 1 ? "key" : "keys"} not in your vault`, "may be test values");
    for (const f of [...formats.values()].slice(0, 8)) say(`  ${f.file}:${f.line}  ${c.dim(`${f.rule} · ${short(f.commit.sha)}`)}`);
    if (formats.size > 8) say(c.dim(`  …and ${formats.size - 8} more`));
  }
  if (keys.size) {
    say();
    say(`Rotate every key above, even if the repo is private: open the project in Dev Tower and start a leak response.`);
    say(c.dim("Only exact values are found; a value split, encoded or changed by hand won't be. Rewriting history is optional and comes after rotating."));
    process.exitCode = 1;
  }
}
