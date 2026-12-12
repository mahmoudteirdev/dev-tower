import { describe, expect, it } from "vitest";
import { buildCopilotTools, sanitizeUiMessagesForAI, type CopilotContextProject } from "../src/copilot.js";

describe("AI Copilot & Secret Redaction", () => {
  const sampleProjects: CopilotContextProject[] = [
    {
      id: "p1",
      name: "mahmoud-dev",
      framework: "Next.js",
      hostingPlatform: "vercel",
      envIgnoredInGit: true,
      resources: [
        {
          kind: "database",
          provider: "neon",
          host: "ep-cool-pine.neon.tech",
          databaseName: "mahmoud_db",
          envKey: "DATABASE_URL",
        },
        {
          kind: "cache",
          provider: "upstash",
          host: "us1-fly.upstash.io",
          databaseName: null,
          envKey: "UPSTASH_REDIS_REST_URL",
        },
      ],
      latestBackup: {
        status: "VERIFIED",
        target: "s3",
        createdAt: "2026-12-08T10:00:00Z",
        verified: true,
      },
    },
  ];

  it("redacts credentials from user chat messages before LLM context", () => {
    const clean = sanitizeUiMessagesForAI([
      {
        id: "m1",
        role: "user",
        parts: [
          {
            type: "text",
            text: "Check postgres://admin:MySecretPass@ep-cool-pine.neon.tech/mahmoud_db and key sk_live_1234567890",
          },
        ],
      },
    ]);

    const part = clean[0]!.parts[0]!;
    if (part.type !== "text") throw new Error("Expected text part");
    expect(part.text).not.toContain("MySecretPass");
    expect(part.text).not.toContain("sk_live_1234567890");
    expect(part.text).toContain("ep-cool-pine.neon.tech");
    expect(part.text).toContain("[REDACTED]");
  });

  it("executes topology and backup tools cleanly without exposing secrets", async () => {
    const tools = buildCopilotTools(sampleProjects);
    const matches = (await tools.findProjectsByDatabaseHost.execute!(
      { hostQuery: "neon.tech" },
      { toolCallId: "t1", messages: [], context: {} },
    )) as { project: string }[];
    expect(matches).toHaveLength(1);
    expect(matches[0]!.project).toBe("mahmoud-dev");

    const backups = (await tools.getBackupStatusSummary.execute!(
      {},
      { toolCallId: "t2", messages: [], context: {} },
    )) as { latestBackup: { verified: boolean } }[];
    expect(backups[0]!.latestBackup.verified).toBe(true);
  });
});
