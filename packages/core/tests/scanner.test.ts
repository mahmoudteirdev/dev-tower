import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { diffEnvironments, parseEnvContent } from "../src/env/diff.js";
import { scanWorkspaceRoot } from "../src/scanner/discover.js";

describe("Scanner & Env Diff", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs) {
      rmSync(dir, { recursive: true, force: true });
    }
    tempDirs.length = 0;
  });

  it("discovers projects, linked Neon/Upstash/Vercel resources, gitignore leaks, and shared host conflicts", () => {
    const root = mkdtempSync(join(tmpdir(), "devtower-scan-"));
    tempDirs.push(root);

    const appA = join(root, "alpha-site");
    mkdirSync(join(appA, ".vercel"), { recursive: true });
    writeFileSync(join(appA, "package.json"), JSON.stringify({ name: "alpha-site", dependencies: { next: "16.0.0" } }));
    writeFileSync(join(appA, ".vercel", "project.json"), JSON.stringify({ projectId: "prj_alpha" }));
    writeFileSync(join(appA, ".gitignore"), "node_modules\n.env*\n");
    writeFileSync(
      join(appA, ".env.local"),
      "DATABASE_URL=postgres://user:secretA@ep-shared.neon.tech/app_a\nUPSTASH_REDIS_REST_URL=https://us1.upstash.io\n",
    );

    const appB = join(root, "beta-api");
    mkdirSync(appB, { recursive: true });
    writeFileSync(join(appB, "package.json"), JSON.stringify({ name: "beta-api", dependencies: { hono: "4.0.0" } }));
    writeFileSync(join(appB, "wrangler.toml"), 'name = "beta-api"\n');
    writeFileSync(join(appB, ".gitignore"), "node_modules\n"); // missing .env!
    writeFileSync(
      join(appB, ".env"),
      "DATABASE_URL=postgres://user:secretB@ep-shared.neon.tech/app_b\n",
    );

    const scan = scanWorkspaceRoot(root);
    expect(scan.projects).toHaveLength(2);
    expect(scan.sharedHostConflicts).toHaveLength(1);
    expect(scan.sharedHostConflicts[0]!.host).toBe("ep-shared.neon.tech");
    expect(scan.sharedHostConflicts[0]!.projects).toEqual(["alpha-site", "beta-api"]);

    const beta = scan.projects.find((p) => p.name === "beta-api")!;
    expect(beta.hostingPlatform).toBe("cloudflare");
    expect(beta.envIgnoredInGit).toBe(false);
    expect(beta.warnings.length).toBeGreaterThan(0);
  });

  it("diffs env files without exposing raw secret values", () => {
    const local = parseEnvContent("DATABASE_URL=postgres://u:p1@db.neon.tech/a\nRESEND_API_KEY=re_12345\nLOCAL_ONLY=1\n");
    const prod = parseEnvContent("DATABASE_URL=postgres://u:p2@db.neon.tech/a\nRESEND_API_KEY=re_12345\nPROD_ONLY=yes\n");

    const diff = diffEnvironments("local", local, "production", prod);
    expect(diff.identicalCount).toBe(1);
    expect(diff.missingInTarget.map((i) => i.key)).toEqual(["LOCAL_ONLY"]);
    expect(diff.extraInTarget.map((i) => i.key)).toEqual(["PROD_ONLY"]);
    expect(diff.differentValues.map((i) => i.key)).toEqual(["DATABASE_URL"]);
    expect(diff.differentValues[0]!.sourceRedacted).not.toContain("p1");
  });
});
