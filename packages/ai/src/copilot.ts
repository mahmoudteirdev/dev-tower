import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { MIN_KNOWN_SECRET_LENGTH, redactKnownValues, redactTextForAI, type KnownSecret } from "@dev-tower/core";
import { convertToModelMessages, isStepCount, streamText, tool, type LanguageModel, type UIMessage } from "ai";
import { z } from "zod";

export type AiProviderName = "anthropic" | "google" | "openai";

export interface CopilotContextProject {
  id: string;
  name: string;
  framework: string | null;
  hostingPlatform: string;
  envIgnoredInGit: boolean;
  resources: Array<{
    kind: string;
    provider: string;
    host: string | null;
    databaseName: string | null;
    envKey: string;
  }>;
  latestBackup?: {
    status: string;
    target: string;
    createdAt: string;
    verified: boolean;
  } | null;
}

export interface CreateCopilotOptions {
  provider: AiProviderName;
  apiKey: string;
  modelId?: string;
  projects: CopilotContextProject[];
  /** The person's own vault values; each is replaced with `[REDACTED:KEY]` before anything leaves. */
  knownSecrets?: KnownSecret[];
  /** COPILOT_MS unless a test sets it. */
  timeoutMs?: number;
  /** Stops the answer, e.g. when the person closes the page. */
  abortSignal?: AbortSignal;
  /** Tests pass a mock model here instead of a provider and key. */
  model?: LanguageModel;
}

export const DEFAULT_MODELS: Record<AiProviderName, string> = {
  anthropic: "claude-opus-5-5",
  google: "gemini-2.5-flash",
  openai: "gpt-4.1",
};

export function resolveLanguageModel(
  provider: AiProviderName,
  apiKey: string,
  modelId?: string,
): LanguageModel {
  const chosenModel = modelId || DEFAULT_MODELS[provider];
  if (!apiKey) {
    throw new Error(`Missing API key for AI provider: ${provider}`);
  }

  switch (provider) {
    case "anthropic": {
      const anthropic = createAnthropic({ apiKey });
      return anthropic(chosenModel);
    }
    case "google": {
      const google = createGoogleGenerativeAI({ apiKey });
      return google(chosenModel);
    }
    case "openai": {
      const openai = createOpenAI({ apiKey });
      return openai(chosenModel);
    }
  }
}

/** What the Secret Redactor did to one request. */
export interface RedactionReport {
  /** Vault keys replaced, once per occurrence. */
  keys: string[];
  /** Every replacement: vault values plus pattern matches (connection passwords, token formats). */
  count: number;
  /** The last user message exactly as it was sent, so the chat can show it redacted. */
  sentUserText: string | null;
}

const countRedactions = (text: string) => text.split("[REDACTED").length - 1;

/**
 * Runs every text part through the Secret Redactor: the person's own vault values
 * first (named by key), then known secret formats.
 */
export function redactMessagesForAI(messages: UIMessage[], known: KnownSecret[] = []) {
  const keys: string[] = [];
  let count = 0;
  const redacted = messages.map((msg) => ({
    ...msg,
    parts: msg.parts.map((part) => {
      if (part.type !== "text") return part;
      const byValue = redactKnownValues(part.text, known);
      const text = redactTextForAI(byValue.text);
      keys.push(...byValue.keys);
      count += countRedactions(text) - countRedactions(part.text);
      return { ...part, text };
    }),
  }));
  const lastUser = [...redacted].reverse().find((m) => m.role === "user");
  const sentUserText = lastUser ? lastUser.parts.map((p) => (p.type === "text" ? p.text : "")).join("") : null;
  return { messages: redacted, report: { keys, count, sentUserText } satisfies RedactionReport };
}

/**
 * Sanitizes UI messages before sending them to any LLM provider so credentials never leak.
 */
export function sanitizeUiMessagesForAI(messages: UIMessage[]): UIMessage[] {
  return redactMessagesForAI(messages).messages;
}

/** Last line of defence: refuse to send if any vault value is still in the outgoing request. */
export function assertNoKnownValues(payload: unknown, known: KnownSecret[]) {
  const json = JSON.stringify(payload);
  const left = known.filter((k) => k.value.length >= MIN_KNOWN_SECRET_LENGTH && json.includes(k.value));
  if (left.length) {
    throw new Error(`Redaction check failed for ${left.map((k) => k.key).join(", ")}; nothing was sent.`);
  }
}

export function buildCopilotTools(projects: CopilotContextProject[]) {
  return {
    listProjects: tool({
      description: "Lists all discovered projects, their hosting platforms, and gitignore safety.",
      inputSchema: z.object({
        hostingFilter: z.string().optional().describe("Optional filter such as vercel or cloudflare"),
      }),
      execute: async ({ hostingFilter }) => {
        const filtered = hostingFilter
          ? projects.filter((p) => p.hostingPlatform.toLowerCase() === hostingFilter.toLowerCase())
          : projects;
        return filtered.map((p) => ({
          id: p.id,
          name: p.name,
          framework: p.framework,
          hostingPlatform: p.hostingPlatform,
          envIgnoredInGit: p.envIgnoredInGit,
          resourceCount: p.resources.length,
        }));
      },
    }),

    findProjectsByDatabaseHost: tool({
      description: "Finds which projects connect to a database or cache host (no credentials returned).",
      inputSchema: z.object({
        hostQuery: z.string().describe("Partial or full hostname, e.g. neon.tech or upstash.io"),
      }),
      execute: async ({ hostQuery }) => {
        const q = hostQuery.toLowerCase();
        return projects
          .filter((p) => p.resources.some((r) => (r.host ?? "").toLowerCase().includes(q)))
          .map((p) => ({
            project: p.name,
            matches: p.resources
              .filter((r) => (r.host ?? "").toLowerCase().includes(q))
              .map((r) => ({
                kind: r.kind,
                provider: r.provider,
                host: redactTextForAI(r.host ?? ""),
                databaseName: r.databaseName,
                envKey: r.envKey,
              })),
          }));
      },
    }),

    getBackupStatusSummary: tool({
      description: "Returns latest encrypted backup and restore verification status per project.",
      inputSchema: z.object({}),
      execute: async () => {
        return projects.map((p) => ({
          project: p.name,
          latestBackup: p.latestBackup ?? { status: "NEVER_RUN", target: "none", verified: false },
        }));
      },
    }),
  };
}

/** Longest one answer may take, tools included. */
export const COPILOT_MS = 120_000;
export const COPILOT_TIMED_OUT = "Copilot timed out after 2 minutes. Ask again, or ask for less at once.";

export async function streamDevTowerCopilot(
  messages: UIMessage[],
  options: CreateCopilotOptions,
) {
  const model = options.model ?? resolveLanguageModel(options.provider, options.apiKey, options.modelId);
  const known = options.knownSecrets ?? [];
  const { messages: sanitized, report } = redactMessagesForAI(messages, known);
  const modelMessages = await convertToModelMessages(sanitized);
  assertNoKnownValues(modelMessages, known);

  const timeout = AbortSignal.timeout(options.timeoutMs ?? COPILOT_MS);
  const result = streamText({
    model,
    system: [
      "You are Dev Tower AI Copilot, an expert infrastructure & DevOps assistant.",
      "You help developers inspect project-to-database links, .env drift, gitignore safety, and encrypted backups (S3 & Google Drive).",
      "CRITICAL SECURITY RULE: Secret values are always redacted. Never ask the user to paste raw passwords or API keys.",
      "Redacted values appear as [REDACTED] or [REDACTED:KEY_NAME]; refer to them by key name and never guess what they were.",
      "Respond concisely and clearly in the user's language (Arabic or English).",
    ].join(" "),
    messages: modelMessages,
    tools: buildCopilotTools(options.projects),
    stopWhen: isStepCount(5),
    abortSignal: options.abortSignal ? AbortSignal.any([options.abortSignal, timeout]) : timeout,
  });
  return { result, report };
}
