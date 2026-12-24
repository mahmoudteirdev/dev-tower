import { describe, expect, it } from "vitest";
import { convertArrayToReadableStream, MockLanguageModelV4 } from "ai/test";
import { buildCopilotTools, sanitizeUiMessagesForAI, streamDevTowerCopilot, type CopilotContextProject } from "../src/copilot.js";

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

  it("sends the model vault values only as [REDACTED:KEY], and reports what it replaced", async () => {
    const model = new MockLanguageModelV4({
      doStream: async () => ({
        stream: convertArrayToReadableStream([
          { type: "text-start", id: "t" },
          { type: "text-delta", id: "t", delta: "ok" },
          { type: "text-end", id: "t" },
          {
            type: "finish",
            finishReason: { unified: "stop", raw: "end_turn" },
            usage: {
              inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
              outputTokens: { total: 1, text: 1, reasoning: 0 },
            },
          },
        ]),
      }),
    });
    const { result, report } = await streamDevTowerCopilot(
      [{ id: "u1", role: "user", parts: [{ type: "text", text: "Is whsec_live_9f8e7d6c the right webhook secret?" }] }],
      { provider: "anthropic", apiKey: "", projects: sampleProjects, model, knownSecrets: [{ key: "STRIPE_WEBHOOK_SECRET", value: "whsec_live_9f8e7d6c" }] },
    );
    await result.consumeStream();

    const sent = JSON.stringify(model.doStreamCalls[0]!.prompt);
    expect(sent).not.toContain("whsec_live_9f8e7d6c");
    expect(sent).toContain("[REDACTED:STRIPE_WEBHOOK_SECRET]");
    expect(report).toEqual({
      keys: ["STRIPE_WEBHOOK_SECRET"],
      count: 1,
      sentUserText: "Is [REDACTED:STRIPE_WEBHOOK_SECRET] the right webhook secret?",
    });
  });

  /** Says a word, then nothing. */
  const stalled = () =>
    new MockLanguageModelV4({
      doStream: async () => ({
        stream: new ReadableStream({
          start(out) {
            out.enqueue({ type: "text-start", id: "t" });
            out.enqueue({ type: "text-delta", id: "t", delta: "ok" });
          },
        }),
      }),
    });
  const ask = [{ id: "u1", role: "user" as const, parts: [{ type: "text" as const, text: "Hi" }] }];

  it("ends an answer that stalls", async () => {
    const { result } = await streamDevTowerCopilot(ask, { provider: "anthropic", apiKey: "", projects: [], model: stalled(), timeoutMs: 200 });
    await expect(result.text).rejects.toMatchObject({ name: "TimeoutError" });
  });

  it("ends a wait for a model that never answers", async () => {
    const model = new MockLanguageModelV4({ doStream: ({ abortSignal }) => new Promise((_, no) => abortSignal!.addEventListener("abort", () => no(abortSignal!.reason))) });
    const { result } = await streamDevTowerCopilot(ask, { provider: "anthropic", apiKey: "", projects: [], model, timeoutMs: 200 });
    const chunks: string[] = [];
    for await (const chunk of result.toUIMessageStream()) chunks.push(chunk.type);
    // The chat route turns this one into its "timed out" sentence.
    expect(chunks.at(-1)).toBe("abort");
    expect(chunks).not.toContain("error");
  });

  it("stops the model when the person leaves", async () => {
    const model = stalled();
    const page = new AbortController();
    const { result } = await streamDevTowerCopilot(ask, { provider: "anthropic", apiKey: "", projects: [], model, abortSignal: page.signal });
    setTimeout(() => page.abort(), 100);
    await result.consumeStream();
    expect(model.doStreamCalls[0]!.abortSignal!.aborted).toBe(true);
  });
});
