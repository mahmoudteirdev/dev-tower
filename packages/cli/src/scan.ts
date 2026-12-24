import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseEnvContent, scanProjectDirectory, scanWorkspaceRoot, type DiscoveredProject } from "@dev-tower/core";
import { call, callOk } from "./api";
import { apiUrl, callerDir } from "./config";
import { c, CliError, fail, ok, say, warn } from "./out";

/** Which vault environment each env file fills. Later files win, so .env.local overrides .env. */
const ENV_FILES: [file: string, environment: string][] = [
  [".env", "local"],
  [".env.local", "local"],
  [".env.production", "production"],
];

export const slugify = (name: string) =>
  name
    .replace(/^@[^/]+\//, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "project";

/** The env values of one project, per environment, read from its own files. */
export function envEntries(projectPath: string) {
  const byEnv = new Map<string, Map<string, string>>();
  for (const [file, environment] of ENV_FILES) {
    let content: string;
    try {
      content = readFileSync(join(projectPath, file), "utf8");
    } catch {
      continue;
    }
    const env = byEnv.get(environment) ?? new Map<string, string>();
    for (const rec of parseEnvContent(content)) if (rec.value) env.set(rec.key, rec.value);
    byEnv.set(environment, env);
  }
  return [...byEnv].flatMap(([environment, env]) => [...env].map(([key, value]) => ({ environment, key, value })));
}

function payload(p: DiscoveredProject, workspaceId: string | undefined) {
  return {
    name: p.name,
    slug: slugify(p.name),
    workspaceId,
    localPath: p.path,
    framework: p.framework,
    hostingPlatform: p.hostingPlatform,
    vercelProjectId: p.vercelProjectId,
    envIgnoredInGit: p.envIgnoredInGit,
    resources: p.resources
      .filter((r) => r.host)
      .map((r) => ({ kind: r.kind, provider: r.provider, host: r.host!, databaseName: r.databaseName, safeEndpoint: r.safeEndpoint, envKey: r.envKey })),
    envEntries: envEntries(p.path),
  };
}

/**
 * `dt scan [path]`: finds projects (the folder itself, or each folder inside it),
 * then sends their topology and env values to your vault. Values travel once,
 * over HTTPS, and are encrypted on arrival; the terminal never prints them.
 */
export async function scan(opts: { path?: string; workspace?: string; dryRun: boolean }) {
  const root = resolve(callerDir(), opts.path ?? ".");
  const single = scanProjectDirectory(root);
  const workspace = single ? null : scanWorkspaceRoot(root);
  const projects = single ? [single] : workspace!.projects;
  const shared = workspace?.sharedHostConflicts ?? [];
  if (!projects.length) throw new CliError(`No projects found in ${root}. A project has a package.json, prisma schema, wrangler config or .env file.`);

  let workspaceId: string | undefined;
  let workspaceName = "Personal";
  if (opts.workspace && !opts.dryRun) {
    const me = await callOk<{ workspaces: { id: string; name: string; role: string }[] }>("/api/cli/me");
    const want = opts.workspace.toLowerCase();
    const ws = me.workspaces.find((w) => w.id === opts.workspace || w.name.toLowerCase() === want);
    if (!ws) throw new CliError(`No workspace called "${opts.workspace}". Run dt whoami to see yours.`);
    workspaceId = ws.id;
    workspaceName = ws.name;
  }

  say(c.dim(`${opts.dryRun ? "Dry run: nothing is sent." : `Scanning into ${workspaceName} on ${apiUrl()}`}`));
  say(c.dim(`${root} · ${projects.length} ${projects.length === 1 ? "project" : "projects"}`));
  say();

  let failed = 0;
  for (const p of projects) {
    const body = payload(p, workspaceId);
    const keys = body.envEntries.length;
    const detail = [p.framework ?? "no framework", p.hostingPlatform, `${body.resources.length} ${body.resources.length === 1 ? "resource" : "resources"}`, `${keys} env ${keys === 1 ? "value" : "values"}`].join(" · ");
    if (opts.dryRun) {
      ok(body.slug, detail);
    } else {
      const res = await call<{ error?: string }>("/api/projects", { body, timeoutMs: 120_000 });
      if (res.ok) ok(body.slug, `${detail}${keys ? " → vault" : ""}`);
      else {
        failed++;
        fail(body.slug, res.data.error ?? `Dev Tower answered ${res.status}.`);
      }
    }
    for (const w of p.warnings) warn(`  ${w}`);
  }
  for (const s of shared) {
    say();
    warn(`${c.err("SHARED")} ${s.provider} host ${s.host}`, `used by ${s.projects.join(", ")}`);
  }
  if (failed) throw new CliError(`${failed} of ${projects.length} projects weren't saved.`);
}
