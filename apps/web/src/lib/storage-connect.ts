import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { GoogleDriveBackupDriver } from "@dev-tower/backup";
import { sha256Hex } from "@dev-tower/core";
import prisma from "./db";
import { securityEmail, securityEvent } from "./devices";
import { requireWorkspaceRole } from "./members";
import { SecurityGateError } from "./security-gate";
import { cleanS3Location, DRIVE_FOLDER, googleClient, googleFetch, googleUrl, s3Driver, seal, testDriver, unseal, type StorageKind } from "./storage";

export interface Actor {
  user: { id: string; email: string };
  session: { id: string };
}

const NAME: Record<StorageKind, string> = { s3: "S3", google_drive: "Google Drive" };

/** Recorded, and told to whoever did it and to the owner: an admin can redirect the owner's backups. */
async function changed(who: Actor, ws: { name: string; owner: { email: string } }, kind: StorageKind, what: "connected" | "changed" | "disconnected") {
  await securityEvent(who.user.id, who.session.id, `STORAGE_${what.toUpperCase()}`, `storage.${kind}`);
  for (const email of new Set([who.user.email, ws.owner.email])) {
    securityEmail(email, `${NAME[kind]} backup storage was ${what}`, `${who.user.email} did this in the workspace ${ws.name}. If that's not right, check Settings › Storage.`);
  }
}

/**
 * The same bucket or Google account always gets the same id in a workspace, so connecting
 * it again after a disconnect makes the backups already there restorable again.
 */
const storageIdFor = (workspaceId: string, ...place: (string | null)[]) => `st_${sha256Hex(JSON.stringify([workspaceId, ...place])).slice(0, 24)}`;

// ---------------------------------------------------------------- S3

/** Saves an S3 bucket only once a file went there and came back. */
export async function connectS3(who: Actor, input: { bucket: string; region: string; endpoint?: string; accessKeyId: string; secretAccessKey: string }) {
  const ws = await requireWorkspaceRole(who.user.id, "ADMIN", { write: true });
  const at = cleanS3Location(input);
  if (await prisma.storageConnection.count({ where: { workspaceId: ws.id, kind: "s3" } })) {
    throw new SecurityGateError("S3 is already connected. Replace its keys, or disconnect it first.", 409, "ALREADY_CONNECTED");
  }
  const error = await testDriver(s3Driver({ ...at, accessKeyId: input.accessKeyId, secret: input.secretAccessKey }));
  if (error) throw new SecurityGateError(`Not saved: ${error}`, 400, "TEST_FAILED");
  await prisma.storageConnection.create({
    data: { id: storageIdFor(ws.id, "s3", at.endpoint, at.bucket), workspaceId: ws.id, kind: "s3", ...at, accessKeyId: input.accessKeyId, secret: seal(input.secretAccessKey), testedAt: new Date() },
  });
  await changed(who, ws, "s3", "connected");
}

/** New keys for the same bucket, so the backups already there stay restorable. */
export async function replaceS3Keys(who: Actor, input: { accessKeyId: string; secretAccessKey: string }) {
  const ws = await requireWorkspaceRole(who.user.id, "ADMIN", { write: true });
  const c = await prisma.storageConnection.findUnique({ where: { workspaceId_kind: { workspaceId: ws.id, kind: "s3" } } });
  if (!c) throw new SecurityGateError("S3 isn’t connected.", 404, "NOT_FOUND");
  const error = await testDriver(s3Driver({ bucket: c.bucket!, region: c.region!, endpoint: c.endpoint, accessKeyId: input.accessKeyId, secret: input.secretAccessKey }));
  if (error) throw new SecurityGateError(`The old keys are still in use: ${error}`, 400, "TEST_FAILED");
  await prisma.storageConnection.update({
    where: { id: c.id },
    data: { accessKeyId: input.accessKeyId, secret: seal(input.secretAccessKey), testedAt: new Date(), testError: null },
  });
  await changed(who, ws, "s3", "changed");
}

// ---------------------------------------------------------------- Google Drive

const STATE_MS = 10 * 60_000;
const stateId = (state: string) => `google-storage:${sha256Hex(state)}`;
/** Only files Dev Tower creates; it can't see the rest of the Drive. */
const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const redirectUri = () => `${process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/api/storage/google/callback`;

/** The Google sign-in page to send the browser to. Bound to this session, single use, 10 minutes. */
export async function startGoogle(who: Actor) {
  const ws = await requireWorkspaceRole(who.user.id, "ADMIN", { write: true });
  const client = googleClient();
  if (!client) throw new SecurityGateError("This server has no Google client in its .env.", 409, "NO_GOOGLE_CLIENT");
  const state = randomBytes(24).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  await prisma.verification.create({
    data: {
      id: randomBytes(12).toString("hex"),
      identifier: stateId(state),
      value: JSON.stringify({ sessionId: who.session.id, workspaceId: ws.id, verifier: seal(verifier) }),
      expiresAt: new Date(Date.now() + STATE_MS),
    },
  });
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: client.clientId,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: `openid email ${DRIVE_SCOPE}`,
    // Offline + consent: Google sends a refresh token every time, not just the first.
    access_type: "offline",
    prompt: "consent",
    state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  }).toString();
  return googleUrl(url.toString());
}

export type GoogleResult = "connected" | "denied" | "expired" | "scope" | "other-account" | "failed";

/** Google sent the browser back: trade the code for a token, make the folder, test it, save it. */
export async function finishGoogle(who: Actor, params: URLSearchParams): Promise<GoogleResult> {
  const state = params.get("state") ?? "";
  const row = await prisma.verification.findFirst({ where: { identifier: stateId(state), expiresAt: { gt: new Date() } } });
  if (!row) return "expired";
  const { count } = await prisma.verification.deleteMany({ where: { id: row.id } });
  const saved = JSON.parse(row.value) as { sessionId: string; workspaceId: string; verifier: string };
  // Someone else's link, or a second use: never attach a Google account that way.
  if (!count || saved.sessionId !== who.session.id) return "expired";
  const ws = await requireWorkspaceRole(who.user.id, "ADMIN", { write: true });
  if (ws.id !== saved.workspaceId) return "expired"; // Switched workspace on the way.
  const code = params.get("code");
  if (!code) return "denied";

  const client = googleClient();
  if (!client) return "failed";
  const res = await googleFetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: client.clientId,
      client_secret: client.clientSecret,
      code,
      code_verifier: unseal(saved.verifier),
      grant_type: "authorization_code",
      redirect_uri: redirectUri(),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const token = (await res.json().catch(() => ({}))) as { refresh_token?: string; id_token?: string; scope?: string };
  if (!res.ok || !token.refresh_token) return "failed";
  // Google lets people untick a permission on its page.
  if (!token.scope?.split(" ").includes(DRIVE_SCOPE)) return "scope";
  const email = emailFrom(token.id_token);

  const existing = await prisma.storageConnection.findUnique({ where: { workspaceId_kind: { workspaceId: ws.id, kind: "google_drive" } } });
  // Reconnecting must reach the backups already there, so it has to be the same account.
  if (existing && existing.email !== email) return "other-account";

  const base = { ...client, refreshToken: token.refresh_token, fetchImpl: googleFetch };
  const folderId = existing?.folderId ?? (await new GoogleDriveBackupDriver(base).createFolder(DRIVE_FOLDER));
  if (await testDriver(new GoogleDriveBackupDriver({ ...base, folderId }))) return "failed";
  const data = { email, folderId, secret: seal(token.refresh_token), expiredAt: null, testedAt: new Date(), testError: null };
  await prisma.storageConnection.upsert({
    where: { workspaceId_kind: { workspaceId: ws.id, kind: "google_drive" } },
    create: { id: storageIdFor(ws.id, "google_drive", email), workspaceId: ws.id, kind: "google_drive", ...data },
    update: data,
  });
  await changed(who, ws, "google_drive", existing ? "changed" : "connected");
  return "connected";
}

/** The token came straight from Google over TLS, so its payload can be read as is. */
function emailFrom(idToken: string | undefined) {
  try {
    const { email } = JSON.parse(Buffer.from(idToken!.split(".")[1]!, "base64url").toString()) as { email?: string };
    return email ?? null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- both

/** Forgets the credentials. The files stay in the owner's storage. */
export async function disconnect(who: Actor, kind: StorageKind) {
  const ws = await requireWorkspaceRole(who.user.id, "ADMIN");
  const c = await prisma.storageConnection.findUnique({ where: { workspaceId_kind: { workspaceId: ws.id, kind } } });
  if (!c) return;
  await prisma.storageConnection.delete({ where: { id: c.id } });
  if (kind === "google_drive") {
    // Best effort: also ends Dev Tower's access on Google's side.
    await googleFetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: unseal(c.secret) }),
      signal: AbortSignal.timeout(15_000),
    }).catch(() => undefined);
  }
  await changed(who, ws, kind, "disconnected");
}
