import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { redactTextForAI } from "@dev-tower/core";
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
}

export const DEFAULT_MODELS: Record<AiProviderName, string> = {
  anthropic: "claude-sonnet-4-20250514",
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

/**
 * Sanitizes UI messages before sending them to any LLM provider so credentials never leak.
 */
export function sanitizeUiMessagesForAI(messages: UIMessage[]): UIMessage[] {
  return messages.map((msg) => ({
    ...msg,
    parts: msg.parts.map((part) => {
      if (part.type === "text") {
        return { ...part, text: redactTextForAI(part.text) };
      }
      return part;
    }),
  }));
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

export async function streamDevTowerCopilot(
  messages: UIMessage[],
  options: CreateCopilotOptions,
) {
  const model = resolveLanguageModel(options.provider, options.apiKey, options.modelId);
  const sanitized = sanitizeUiMessagesForAI(messages);
  const modelMessages = await convertToModelMessages(sanitized);

  return streamText({
    model,
    system: [
      "You are Dev Tower AI Copilot, an expert infrastructure & DevOps assistant.",
      "You help developers inspect project-to-database links, .env drift, gitignore safety, and encrypted backups (S3 & Google Drive).",
      "CRITICAL SECURITY RULE: Secret values are always redacted. Never ask the user to paste raw passwords or API keys.",
      "Respond concisely and clearly in the user's language (Arabic or English).",
    ].join(" "),
    messages: modelMessages,
    tools: buildCopilotTools(options.projects),
    stopWhen: isStepCount(5),
  });
}
