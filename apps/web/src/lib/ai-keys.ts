import "server-only";

import { DEFAULT_MODELS, type AiProviderName } from "@dev-tower/ai";
import { decryptSecret, MIN_KNOWN_SECRET_LENGTH, type KnownSecret } from "@dev-tower/core";
import prisma from "./db";
import { visibleTo } from "./members";

export const AI_PROVIDERS: { id: AiProviderName; name: string; env: string; hint: string }[] = [
  { id: "anthropic", name: "Claude", env: "ANTHROPIC_API_KEY", hint: "sk-ant-…" },
  { id: "google", name: "Gemini", env: "GOOGLE_GENERATIVE_AI_API_KEY", hint: "AIza…" },
  { id: "openai", name: "OpenAI", env: "OPENAI_API_KEY", hint: "sk-…" },
];

export function isAiProvider(id: unknown): id is AiProviderName {
  return AI_PROVIDERS.some((p) => p.id === id);
}

/** What the chat shows under each answer: the provider, and what the Secret Redactor replaced. */
export type CopilotMetadata = { provider: AiProviderName; redacted: number; keys: string[]; sent: string | null };

function vaultKey() {
  const masterKey = process.env.VAULT_MASTER_KEY;
  if (!masterKey) throw new Error("VAULT_MASTER_KEY isn't set on the server.");
  return masterKey;
}

export interface AiProviderRow {
  id: AiProviderName;
  name: string;
  hint: string;
  model: string;
  /** Where the key comes from: your vault, the server's .env, or nowhere yet. */
  source: "vault" | "server" | null;
  prefix: string | null;
  savedAt: string | null;
  isDefault: boolean;
}

/** Each provider with the key Copilot would use for this person. A vault key wins over the server's. */
export async function loadAiProviders(userId: string): Promise<AiProviderRow[]> {
  const keys = await prisma.aiProviderKey.findMany({ where: { userId } });
  const rows: AiProviderRow[] = AI_PROVIDERS.map((p) => {
    const k = keys.find((x) => x.provider === p.id);
    return {
      id: p.id,
      name: p.name,
      hint: p.hint,
      model: k?.modelId || DEFAULT_MODELS[p.id],
      source: k ? "vault" : process.env[p.env] ? "server" : null,
      prefix: k?.keyPrefix ?? null,
      savedAt: k ? k.updatedAt.toISOString() : null,
      isDefault: !!k?.isDefault,
    };
  });
  // No default chosen yet: the first provider that has a key.
  if (!rows.some((r) => r.isDefault)) {
    const first = rows.find((r) => r.source);
    if (first) first.isDefault = true;
  }
  return rows;
}

/** The key and model for one request; `provider` falls back to the default. Null when there's no key. */
export async function resolveAiKey(userId: string, provider?: AiProviderName) {
  const rows = await loadAiProviders(userId);
  const row = rows.find((r) => (provider ? r.id === provider : r.isDefault));
  if (!row?.source) return null;
  if (row.source === "server") {
    return { provider: row.id, apiKey: process.env[AI_PROVIDERS.find((p) => p.id === row.id)!.env]!, modelId: row.model };
  }
  const k = await prisma.aiProviderKey.findUniqueOrThrow({ where: { userId_provider: { userId, provider: row.id } } });
  return { provider: row.id, apiKey: decryptSecret(k.encryptedKey, vaultKey()), modelId: row.model };
}

/** Every vault value this person can reach, by key name, so the redactor can replace it before a request leaves. */
export async function knownSecretsFor(userId: string): Promise<KnownSecret[]> {
  const secrets = await prisma.encryptedSecret.findMany({
    where: { environment: { project: visibleTo(userId, "DEVELOPER") } },
    select: { key: true, encryptedVal: true },
  });
  const masterKey = vaultKey();
  return secrets
    .map((s) => ({ key: s.key, value: decryptSecret(s.encryptedVal, masterKey) }))
    .filter((s) => s.value.length >= MIN_KNOWN_SECRET_LENGTH);
}
