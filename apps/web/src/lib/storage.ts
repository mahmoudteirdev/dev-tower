import "server-only";

import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import {
  DRIVE_ACCESS_ENDED,
  GoogleDriveBackupDriver,
  LocalFolderBackupDriver,
  S3BackupDriver,
  type BackupStorageDriver,
  type BackupTargetType,
} from "@dev-tower/backup";
import { decryptSecret, encryptSecret, redactTextForAI } from "@dev-tower/core";
import type { StorageConnection } from "@prisma/client";
import prisma from "./db";
import { allowPrivateStorage, publicHttpsAgent, publicHttpsOrigin } from "./public-net";
import { SecurityGateError } from "./security-gate";

/**
 * Where backups go. A workspace that connected its own storage uses only that;
 * otherwise the server's own setup in .env. A folder is only ever the server's:
 * a path typed by a user would be a path on this machine.
 */
export type StorageKind = "s3" | "google_drive";

export interface Destination {
  target: BackupTargetType;
  label: string;
  /** Where it writes, without credentials. */
  location: string | null;
  driver: BackupStorageDriver | null;
  /** What to do when it isn't set up. */
  setup: string;
  /** The workspace's own connection; null is the server's setup. */
  storageId: string | null;
}

const CONNECT = "Connect it in Settings › Storage";
export const DRIVE_FOLDER = "Dev Tower Backups";

function masterKey() {
  const key = process.env.VAULT_MASTER_KEY;
  if (!key) throw new Error("VAULT_MASTER_KEY isn't set on the server.");
  return key;
}
export const seal = (value: string) => encryptSecret(value, masterKey());
export const unseal = (value: string) => decryptSecret(value, masterKey());

/** Google's API; tests on this machine can point it at a stand-in. Never in production. */
export function googleUrl(address: string) {
  const standIn = process.env.NODE_ENV !== "production" ? process.env.GOOGLE_STAND_IN : undefined;
  if (!standIn) return address;
  const url = new URL(address);
  return `${standIn}/${url.hostname}${url.pathname}${url.search}`;
}
export const googleFetch: typeof fetch = (input, init) => fetch(googleUrl(String(input)), init);

/** The Google Cloud OAuth client that "Connect Google Drive" signs people in with. */
export function googleClient() {
  const clientId = process.env.GOOGLE_DRIVE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_DRIVE_CLIENT_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export function serverDestinations(): Destination[] {
  const env = process.env;
  const localDir = env.BACKUP_LOCAL_DIR ? resolve(env.BACKUP_LOCAL_DIR) : null;
  const s3 = env.BACKUP_S3_BUCKET && env.BACKUP_S3_ACCESS_KEY_ID && env.BACKUP_S3_SECRET_ACCESS_KEY;
  const google = googleClient();
  const drive = google && env.GOOGLE_DRIVE_REFRESH_TOKEN;
  return [
    {
      target: "local",
      label: "Local folder",
      location: localDir,
      driver: localDir ? new LocalFolderBackupDriver(localDir) : null,
      setup: "Set BACKUP_LOCAL_DIR in apps/web/.env",
      storageId: null,
    },
    {
      target: "s3",
      label: "AWS S3",
      location: s3 ? `s3://${env.BACKUP_S3_BUCKET}/${env.BACKUP_S3_REGION ?? ""}` : null,
      driver: s3
        ? new S3BackupDriver({
            bucket: env.BACKUP_S3_BUCKET!,
            region: env.BACKUP_S3_REGION || "us-east-1",
            accessKeyId: env.BACKUP_S3_ACCESS_KEY_ID!,
            secretAccessKey: env.BACKUP_S3_SECRET_ACCESS_KEY!,
            endpoint: env.BACKUP_S3_ENDPOINT || undefined,
          })
        : null,
      setup: CONNECT,
      storageId: null,
    },
    {
      target: "google_drive",
      label: "Google Drive",
      location: drive ? `Drive › ${DRIVE_FOLDER}` : null,
      driver: drive
        ? new GoogleDriveBackupDriver({
            ...google,
            refreshToken: env.GOOGLE_DRIVE_REFRESH_TOKEN!,
            folderId: env.GOOGLE_DRIVE_FOLDER_ID || undefined,
            fetchImpl: googleFetch,
          })
        : null,
      setup: CONNECT,
      storageId: null,
    },
  ];
}

export function s3Driver(c: { bucket: string; region: string; endpoint: string | null; accessKeyId: string; secret: string }) {
  return new S3BackupDriver({
    bucket: c.bucket,
    region: c.region,
    accessKeyId: c.accessKeyId,
    secretAccessKey: c.secret,
    endpoint: c.endpoint ?? undefined,
    requestHandler: allowPrivateStorage() ? undefined : { httpsAgent: publicHttpsAgent, connectionTimeout: 5000 },
  });
}

function fromConnection(c: StorageConnection): Destination {
  if (c.kind === "s3") {
    return {
      target: "s3",
      label: c.endpoint ? "S3" : "AWS S3",
      location: `s3://${c.bucket}/${c.region}`,
      driver: s3Driver({ bucket: c.bucket!, region: c.region!, endpoint: c.endpoint, accessKeyId: c.accessKeyId!, secret: unseal(c.secret) }),
      setup: CONNECT,
      storageId: c.id,
    };
  }
  const google = googleClient();
  return {
    target: "google_drive",
    label: "Google Drive",
    location: `Drive › ${DRIVE_FOLDER}`,
    driver: google && new GoogleDriveBackupDriver({ ...google, refreshToken: unseal(c.secret), folderId: c.folderId ?? undefined, fetchImpl: googleFetch }),
    setup: google ? CONNECT : "This server has no Google client in its .env",
    storageId: c.id,
  };
}

/** Every kind of destination for a workspace; the ones with a driver are in use. */
export async function destinationsFor(workspaceId: string): Promise<Destination[]> {
  const own = await prisma.storageConnection.findMany({ where: { workspaceId } });
  const server = serverDestinations();
  if (!own.length) return server;
  return server.map((d) => {
    const c = own.find((o) => o.kind === d.target);
    return c ? fromConnection(c) : { ...d, location: null, driver: null };
  });
}

/** Where a snapshot really is, which may not be where new backups go. Null when that storage was disconnected. */
export async function destinationOf(workspaceId: string, snapshot: { target: string; storageId: string | null }) {
  if (!snapshot.storageId) return serverDestinations().find((d) => d.target === snapshot.target && d.driver) ?? null;
  const c = await prisma.storageConnection.findFirst({ where: { id: snapshot.storageId, workspaceId } });
  const d = c && fromConnection(c);
  return d?.driver ? d : null;
}

/** After each upload: an expired Google account shows as expired until one works again. */
export async function noteUpload(storageId: string | null, error: string | null) {
  if (!storageId) return;
  if (error?.includes(DRIVE_ACCESS_ENDED)) {
    await prisma.storageConnection.updateMany({ where: { id: storageId, expiredAt: null }, data: { expiredAt: new Date() } });
  } else if (!error) {
    await prisma.storageConnection.updateMany({ where: { id: storageId, expiredAt: { not: null } }, data: { expiredAt: null } });
  }
}

/** What went wrong, in words that say what to change. */
function explain(err: unknown) {
  const e = err as { name?: string; code?: string; message?: string };
  const known: Record<string, string> = {
    NoSuchBucket: "There’s no bucket with that name there.",
    InvalidAccessKeyId: "That access key isn’t valid.",
    SignatureDoesNotMatch: "The secret key doesn’t match the access key.",
    AccessDenied: "These keys can’t write and read in that bucket. They need s3:PutObject and s3:GetObject.",
    PermanentRedirect: "The bucket is in another region.",
    AuthorizationHeaderMalformed: "The bucket is in another region.",
    ENOTFOUND: "That address doesn’t exist.",
    PRIVATE_ADDRESS: "That address is on a private network, so this server won’t connect to it.",
  };
  const text = known[e.name ?? ""] ?? known[e.code ?? ""] ?? e.message ?? "It didn’t answer.";
  return redactTextForAI(text).slice(0, 200);
}

/** Writes 1 KiB, reads it back and compares. Returns why it failed, or null. */
export async function testDriver(driver: S3BackupDriver | GoogleDriveBackupDriver) {
  const payload = randomBytes(1024);
  const round = async () => {
    const up = await driver.upload("devtower/connection-test", payload, {
      projectId: "connection-test",
      resourceName: "connection-test",
      filename: "connection-test",
      createdAt: new Date().toISOString(),
      plaintextSha256: "",
      ciphertextSha256: "",
      plaintextBytes: payload.length,
      encryptedBytes: payload.length,
    }, 20_000);
    const back = await driver.download(up.remoteId ?? up.remoteKey, 20_000);
    if (driver instanceof GoogleDriveBackupDriver && up.remoteId) await driver.remove(up.remoteId).catch(() => undefined);
    if (!back.equals(payload)) throw new Error("The file came back different.");
  };
  try {
    await Promise.race([round(), new Promise((_, no) => setTimeout(() => no(new Error("It took longer than 20 seconds.")), 20_000))]);
    return null;
  } catch (err) {
    return explain(err);
  }
}

/** Checks a connection now and remembers the answer. */
export async function testConnection(workspaceId: string, kind: StorageKind) {
  const c = await prisma.storageConnection.findUnique({ where: { workspaceId_kind: { workspaceId, kind } } });
  if (!c) throw new SecurityGateError("That storage isn’t connected.", 404, "NOT_FOUND");
  const driver = fromConnection(c).driver as S3BackupDriver | GoogleDriveBackupDriver | null;
  if (!driver) throw new SecurityGateError("This server has no Google client in its .env.", 409, "NO_GOOGLE_CLIENT");
  const error = await testDriver(driver);
  await prisma.storageConnection.update({ where: { id: c.id }, data: { testedAt: new Date(), testError: error } });
  await noteUpload(c.id, error);
  return error;
}

/** Bucket, region and endpoint end up in a host name, so only their real alphabets pass. */
export function cleanS3Location(input: { bucket: string; region: string; endpoint?: string }) {
  const bucket = input.bucket.trim();
  const region = input.region.trim();
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket)) throw new SecurityGateError("Bucket names use lowercase letters, digits, dots and dashes.", 400, "BAD_REQUEST");
  if (!/^[a-z0-9-]{2,40}$/.test(region)) throw new SecurityGateError("Enter the region’s code, such as eu-central-1. For R2 use auto.", 400, "BAD_REQUEST");
  if (!input.endpoint?.trim()) return { bucket, region, endpoint: null };
  const endpoint = publicHttpsOrigin(input.endpoint);
  if (!endpoint) throw new SecurityGateError("The endpoint must be an https:// address with a public host name and nothing after it.", 400, "BAD_REQUEST");
  return { bucket, region, endpoint };
}

/** What Settings › Storage shows. No secret leaves here, only the start of the access key. */
export async function storageView(workspaceId: string) {
  const [connections, stored] = await Promise.all([
    prisma.storageConnection.findMany({ where: { workspaceId } }),
    prisma.backupSnapshot.groupBy({
      by: ["target", "storageId"],
      where: { status: "UPLOADED", job: { project: { workspaceId } } },
      _count: true,
      _sum: { encryptedBytes: true },
    }),
  ]);
  const server = serverDestinations();
  const card = (kind: StorageKind) => {
    const c = connections.find((x) => x.kind === kind);
    const s = stored.find((x) => x.target === kind && x.storageId === (c?.id ?? null));
    return {
      kind,
      state: c ? (c.expiredAt ? ("EXPIRED" as const) : ("CONNECTED" as const)) : connections.length === 0 && server.find((d) => d.target === kind)!.driver ? ("SERVER" as const) : ("NONE" as const),
      bucket: c?.bucket ?? null,
      region: c?.region ?? null,
      endpoint: c?.endpoint ?? null,
      accessKey: c?.accessKeyId ? `${c.accessKeyId.slice(0, 4)}••••••••` : null,
      email: c?.email ?? null,
      expiredAt: c?.expiredAt ?? null,
      testedAt: c?.testedAt ?? null,
      testError: c?.testError ?? null,
      snapshots: s?._count ?? 0,
      bytes: s?._sum.encryptedBytes ?? 0,
    };
  };
  return {
    s3: card("s3"),
    drive: card("google_drive"),
    own: connections.length > 0,
    /** Labels only: the server's folder path is nobody's business but the operator's. */
    server: server.filter((d) => d.driver).map((d) => d.label),
    googleReady: !!googleClient(),
  };
}
