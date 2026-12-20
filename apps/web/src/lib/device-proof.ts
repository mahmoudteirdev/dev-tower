import "server-only";

import { createHmac, createPublicKey, randomBytes, timingSafeEqual, verify } from "node:crypto";
import { z } from "zod";
import { auth } from "./auth";
import { SecurityGateError } from "./security-gate";
import { verifyDeviceTotp } from "./step-up";

/**
 * A paired phone's step-up: Face ID unlocks the phone's own key, which signs a
 * short-lived challenge from here, plus the account's 2FA code. A copied device
 * token alone can't pass it, and neither can a phone without the person.
 */

const TTL_MS = 2 * 60_000;

const mac = (body: string) => createHmac("sha256", auth.options.secret!).update(`device-challenge:${body}`).digest("base64url");

/** Signed, not stored: it names the token, the action and when it expires. */
export function deviceChallenge(tokenId: string, action: string) {
  const body = Buffer.from(JSON.stringify({ t: tokenId, a: action, e: Date.now() + TTL_MS, n: randomBytes(16).toString("base64url") })).toString("base64url");
  return `${body}.${mac(body)}`;
}

const Signed = z.object({ challenge: z.string().max(500), signature: z.string().max(200) });
const Proof = Signed.extend({ totp: z.unknown() });

/** 403, not 401: a 401 tells the phone its token is gone and signs it out. */
const refuse = (message: string) => new SecurityGateError(message, 403, "DEVICE_PROOF_FAILED");

type PhoneToken = { id: string; userId: string; publicKey: string | null };

/** Face ID alone: the phone's key signed this action's challenge. For actions that reveal nothing (running a backup). */
export function requireDeviceSignature(token: PhoneToken, action: string, proof: unknown) {
  const p = Signed.safeParse(proof);
  if (!p.success) throw new SecurityGateError("Confirm with Face ID.", 400, "STEP_UP_REQUIRED");
  checkSignature(token, action, p.data);
}

/** Face ID and the 2FA code: for what reveals or replaces a value. */
export async function requireDeviceStepUp(token: PhoneToken, action: string, proof: unknown) {
  const p = Proof.safeParse(proof);
  if (!p.success) throw new SecurityGateError("Confirm with Face ID and your 2FA code.", 400, "STEP_UP_REQUIRED");
  checkSignature(token, action, p.data);
  // Last, so a stale challenge doesn't use up a 2FA try.
  await verifyDeviceTotp(token.userId, action, p.data.totp);
}

function checkSignature(token: PhoneToken, action: string, p: z.infer<typeof Signed>) {
  if (!token.publicKey) throw refuse("This phone was paired before it had its own key. Unpair it and pair again.");

  const [body = "", sig = ""] = p.challenge.split(".");
  const want = Buffer.from(mac(body));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) throw refuse("That confirmation wasn't started here. Try again.");
  const c = JSON.parse(Buffer.from(body, "base64url").toString()) as { t: string; a: string; e: number };
  if (c.t !== token.id || c.a !== action) throw refuse("That confirmation was for something else. Try again.");
  if (c.e < Date.now()) throw refuse("That confirmation took too long. Try again.");

  const key = createPublicKey({ key: Buffer.from(token.publicKey, "base64"), format: "der", type: "spki" });
  const signed = verify("sha256", Buffer.from(p.challenge), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(p.signature, "base64"));
  if (!signed) throw refuse("This phone's key didn't sign that. Unpair it and pair again.");
}
