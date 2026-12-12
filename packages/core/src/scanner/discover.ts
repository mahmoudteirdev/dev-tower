import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { parseEnvContent } from "../env/diff.js";
import { redactConnectionUrl, type ResourceProvider } from "../security/redactor.js";

export interface DiscoveredResource {
  kind: "database" | "cache" | "hosting" | "storage" | "email" | "auth";
  provider: ResourceProvider | "better-auth" | "firebase" | "github";
  host: string | null;
  databaseName: string | null;
  safeEndpoint: string;
  envKey: string;
}

export interface DiscoveredProject {
  name: string;
  path: string;
  framework: string | null;
  hostingPlatform: "vercel" | "cloudflare" | "unknown";
  vercelProjectId?: string;
  envFiles: string[];
  envKeysCount: number;
  envIgnoredInGit: boolean;
  warnings: string[];
  resources: DiscoveredResource[];
}

export interface SharedHostConflict {
  host: string;
  provider: string;
  projects: string[];
}

export interface WorkspaceScanResult {
  scannedAt: string;
  rootPath: string;
  projects: DiscoveredProject[];
  sharedHostConflicts: SharedHostConflict[];
}

function safeReadText(filePath: string): string | null {
  try {
    return readFileSync(filePath, "utf8");
  } catch {
    return null;
  }
}

function detectFramework(pkgJson: Record<string, unknown> | null): string | null {
  if (!pkgJson) return null;
  const deps = {
    ...(typeof pkgJson.dependencies === "object" && pkgJson.dependencies ? pkgJson.dependencies : {}),
    ...(typeof pkgJson.devDependencies === "object" && pkgJson.devDependencies ? pkgJson.devDependencies : {}),
  } as Record<string, string>;

  if (deps["next"]) return "Next.js";
  if (deps["expo"]) return "Expo";
  if (deps["astro"]) return "Astro";
  if (deps["svelte"]) return "SvelteKit";
  if (deps["hono"]) return "Hono";
  if (deps["react"]) return "React";
  return null;
}

function checkEnvGitignoreSafety(gitignoreText: string | null, envFiles: string[]): boolean {
  if (envFiles.length === 0) return true;
  if (!gitignoreText) return false;
  const lines = gitignoreText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));

  const ignoresAllEnv = lines.some((l) => l === ".env" || l === ".env*" || l === ".env*.local");
  if (ignoresAllEnv) return true;

  return envFiles
    .filter((f) => f !== ".env.example")
    .every((f) => lines.includes(f));
}

/**
 * Inspects a single project directory to extract its framework, hosting config, env safety, and linked databases/services.
 */
export function scanProjectDirectory(projectPath: string): DiscoveredProject | null {
  if (!existsSync(projectPath)) return null;
  const pkgRaw = safeReadText(join(projectPath, "package.json"));
  const prismaRaw = safeReadText(join(projectPath, "prisma", "schema.prisma"));
  const wranglerToml = safeReadText(join(projectPath, "wrangler.toml"));
  const wranglerJsonc = safeReadText(join(projectPath, "wrangler.jsonc"));
  const vercelProjectRaw = safeReadText(join(projectPath, ".vercel", "project.json"));

  const candidateEnvNames = [".env", ".env.local", ".env.production", ".env.example"];
  const envFiles = candidateEnvNames.filter((name) => existsSync(join(projectPath, name)));

  if (!pkgRaw && !prismaRaw && !wranglerToml && !wranglerJsonc && envFiles.length === 0) {
    return null;
  }

  let pkgJson: Record<string, unknown> | null = null;
  if (pkgRaw) {
    try {
      pkgJson = JSON.parse(pkgRaw) as Record<string, unknown>;
    } catch {
      pkgJson = null;
    }
  }

  const name =
    (typeof pkgJson?.name === "string" && pkgJson.name.trim()) || basename(projectPath);

  let hostingPlatform: "vercel" | "cloudflare" | "unknown" = "unknown";
  let vercelProjectId: string | undefined;
  if (vercelProjectRaw) {
    hostingPlatform = "vercel";
    try {
      const parsed = JSON.parse(vercelProjectRaw) as { projectId?: string };
      vercelProjectId = parsed.projectId;
    } catch {
      // ignore malformed project.json
    }
  } else if (wranglerToml || wranglerJsonc) {
    hostingPlatform = "cloudflare";
  }

  const resources: DiscoveredResource[] = [];
  const seenResourceKeys = new Set<string>();
  const allEnvKeys = new Set<string>();
  const warnings: string[] = [];

  for (const envName of envFiles) {
    const content = safeReadText(join(projectPath, envName));
    if (!content) continue;
    const records = parseEnvContent(content);
    for (const rec of records) {
      allEnvKeys.add(rec.key);
      if (envName === ".env.example") continue;

      const upper = rec.key.toUpperCase();
      if (
        upper.includes("DATABASE_URL") ||
        upper.includes("DIRECT_URL") ||
        upper.includes("POSTGRES_URL") ||
        upper.includes("SUPABASE_DB")
      ) {
        const info = redactConnectionUrl(rec.value);
        const dedupKey = `${info.provider}:${info.host}:${rec.key}`;
        if (!seenResourceKeys.has(dedupKey)) {
          seenResourceKeys.add(dedupKey);
          resources.push({
            kind: "database",
            provider: info.provider,
            host: info.host,
            databaseName: info.database,
            safeEndpoint: info.safeUrl,
            envKey: rec.key,
          });
        }
      } else if (upper.includes("REDIS") || upper.includes("UPSTASH")) {
        const info = redactConnectionUrl(rec.value);
        const provider = info.provider === "unknown" ? "upstash" : info.provider;
        const dedupKey = `${provider}:${info.host}:${rec.key}`;
        if (!seenResourceKeys.has(dedupKey)) {
          seenResourceKeys.add(dedupKey);
          resources.push({
            kind: "cache",
            provider,
            host: info.host,
            databaseName: info.database,
            safeEndpoint: info.safeUrl,
            envKey: rec.key,
          });
        }
      } else if (upper === "RESEND_API_KEY") {
        resources.push({
          kind: "email",
          provider: "resend",
          host: "api.resend.com",
          databaseName: null,
          safeEndpoint: "https://api.resend.com",
          envKey: rec.key,
        });
      } else if (upper === "UPLOADTHING_TOKEN" || upper === "UPLOADTHING_SECRET") {
        resources.push({
          kind: "storage",
          provider: "uploadthing",
          host: "uploadthing.com",
          databaseName: null,
          safeEndpoint: "https://uploadthing.com",
          envKey: rec.key,
        });
      }
    }
  }

  const gitignoreText = safeReadText(join(projectPath, ".gitignore"));
  const envIgnoredInGit = checkEnvGitignoreSafety(gitignoreText, envFiles);
  if (!envIgnoredInGit) {
    warnings.push("Unprotected .env file detected: missing .env rule in .gitignore.");
  }

  return {
    name,
    path: projectPath,
    framework: detectFramework(pkgJson),
    hostingPlatform,
    vercelProjectId,
    envFiles,
    envKeysCount: allEnvKeys.size,
    envIgnoredInGit,
    warnings,
    resources,
  };
}

/**
 * Scans a root workspace directory (such as G:\Coding) and detects projects and shared database host collisions.
 */
export function scanWorkspaceRoot(rootPath: string): WorkspaceScanResult {
  const projects: DiscoveredProject[] = [];
  const entries = readdirSync(rootPath);

  for (const entry of entries) {
    if (entry.startsWith(".") || entry === "node_modules") continue;
    const fullPath = join(rootPath, entry);
    try {
      if (!statSync(fullPath).isDirectory()) continue;
    } catch {
      continue;
    }
    const discovered = scanProjectDirectory(fullPath);
    if (discovered) {
      projects.push(discovered);
    }
  }

  const hostToProjects = new Map<string, { provider: string; projects: Set<string> }>();
  for (const project of projects) {
    for (const res of project.resources) {
      if (!res.host || res.kind !== "database") continue;
      const existing = hostToProjects.get(res.host) ?? {
        provider: res.provider,
        projects: new Set<string>(),
      };
      existing.projects.add(project.name);
      hostToProjects.set(res.host, existing);
    }
  }

  const sharedHostConflicts: SharedHostConflict[] = [];
  for (const [host, data] of hostToProjects.entries()) {
    if (data.projects.size > 1) {
      sharedHostConflicts.push({
        host,
        provider: data.provider,
        projects: Array.from(data.projects).sort(),
      });
    }
  }

  return {
    scannedAt: new Date().toISOString(),
    rootPath,
    projects,
    sharedHostConflicts,
  };
}
