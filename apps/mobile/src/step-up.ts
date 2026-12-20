import { signChallenge } from "./device";

type Request = <T>(path: string, opts?: { method?: string; body?: unknown }) => Promise<T>;
export type StepUp = { challenge: string; signature: string };

/**
 * Face ID half of a phone step-up: the server's challenge, signed with this phone's key.
 * The 2FA code is added when the step needs one. Null when Face ID was cancelled.
 */
export async function signFor(request: Request, action: "vault.unlock" | "leak.update" | "backup.run", prompt: string): Promise<StepUp | null> {
  const { challenge } = await request<{ challenge: string }>("/api/mobile/challenge", { body: { action } });
  const signature = await signChallenge(challenge, prompt);
  return signature ? { challenge, signature } : null;
}
