import { describe, expect, it, vi } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createRecoveryKit,
  decryptBackupBuffer,
  decryptBackupWithKit,
  downloadBackup,
  encryptBackupBuffer,
  GoogleDriveBackupDriver,
  kitKeys,
  LocalFolderBackupDriver,
  runEncryptedBackup,
  S3BackupDriver,
} from "../src/index.js";

describe("Encrypted Backup & Drivers", () => {
  const masterKey = "backup-master-key-at-least-32-chars!";

  it("compresses, encrypts, and verifies SHA-256 on decrypt", () => {
    const rawSql = Buffer.from("-- PostgreSQL dump\nCREATE TABLE users(id int);\nINSERT INTO users VALUES (1);\n");
    const encrypted = encryptBackupBuffer(rawSql, masterKey);
    expect(encrypted.buffer.toString("utf8")).not.toContain("CREATE TABLE users");

    const restored = decryptBackupBuffer(encrypted.buffer, masterKey);
    expect(restored.rawData.equals(rawSql)).toBe(true);
    expect(restored.plaintextSha256).toBe(encrypted.plaintextSha256);
  });

  it("uploads to mocked S3 and Google Drive and passes restore drill", async () => {
    const s3Store = new Map<string, Buffer>();
    const s3Driver = new S3BackupDriver({
      bucket: "dev-tower-backups",
      region: "us-east-1",
      accessKeyId: "test",
      secretAccessKey: "test",
      client: {
        send: vi.fn(async (cmd: { constructor: { name: string }; input: { Key: string; Body?: Buffer } }) => {
          if (cmd.constructor.name === "PutObjectCommand") {
            s3Store.set(cmd.input.Key, cmd.input.Body!);
            return {};
          }
          if (cmd.constructor.name === "GetObjectCommand") {
            const buf = s3Store.get(cmd.input.Key)!;
            return {
              Body: {
                transformToByteArray: async () => new Uint8Array(buf),
              },
            };
          }
          return {};
        }) as never,
      },
    });

    const gdriveStore = new Map<string, Buffer>();
    const fakeFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes("oauth2.googleapis.com")) {
        return new Response(JSON.stringify({ access_token: "ya29.mock" }), { status: 200 });
      }
      if (urlStr.includes("upload/drive/v3/files")) {
        const body = init?.body as Buffer;
        const delimiter = Buffer.from("Content-Type: application/octet-stream\r\n\r\n");
        const start = body.indexOf(delimiter) + delimiter.length;
        const end = body.lastIndexOf(Buffer.from("\r\n--devtower-"));
        gdriveStore.set("file_123", body.subarray(start, end));
        return new Response(JSON.stringify({ id: "file_123" }), { status: 200 });
      }
      if (urlStr.includes("drive/v3/files/file_123?alt=media")) {
        return new Response(new Uint8Array(gdriveStore.get("file_123")!), { status: 200 });
      }
      return new Response("Not Found", { status: 404 });
    });

    const gdriveDriver = new GoogleDriveBackupDriver({
      clientId: "cid",
      clientSecret: "csec",
      refreshToken: "rtok",
      folderId: "folder_1",
      fetchImpl: fakeFetch as unknown as typeof fetch,
    });

    const rawSql = Buffer.from("SELECT 42 AS answer;");
    const { metadata, uploads } = await runEncryptedBackup({
      projectId: "mahmoud-dev",
      resourceName: "neon-prod",
      rawDump: rawSql,
      masterKey,
      drivers: [s3Driver, gdriveDriver],
      timestamp: new Date("2026-12-08T12:00:00Z"),
    });

    expect(uploads).toHaveLength(2);
    const s3Upload = uploads.find((u) => u.target === "s3");
    const driveUpload = uploads.find((u) => u.target === "google_drive");
    if (!s3Upload?.ok || !driveUpload?.ok) throw new Error("upload failed");
    expect(driveUpload.remoteId).toBe("file_123");

    const fromS3 = await downloadBackup(s3Driver, s3Upload.remoteKey, metadata.plaintextSha256, masterKey);
    expect(fromS3.equals(rawSql)).toBe(true);
    const fromDrive = await downloadBackup(gdriveDriver, driveUpload.remoteId!, metadata.plaintextSha256, masterKey);
    expect(fromDrive.equals(rawSql)).toBe(true);
  });

  it("reports a failing destination without stopping the others", async () => {
    const dir = await mkdtemp(join(tmpdir(), "dt-backup-"));
    try {
      const broken = { target: "s3" as const, upload: async () => { throw new Error("403 InvalidAccessKeyId"); }, download: async () => Buffer.alloc(0) };
      const local = new LocalFolderBackupDriver(dir);
      const { metadata, uploads } = await runEncryptedBackup({
        projectId: "p1", resourceName: "db", rawDump: Buffer.from("dump"), masterKey, drivers: [broken, local],
      });
      expect(uploads[0]).toEqual({ target: "s3", ok: false, error: "403 InvalidAccessKeyId" });
      const ok = uploads[1]!;
      if (!ok.ok) throw new Error("local upload failed");
      expect((await downloadBackup(local, ok.remoteKey, metadata.plaintextSha256, masterKey)).toString()).toBe("dump");
      await expect(local.download("../outside")).rejects.toThrow(/escapes/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("Recovery Kit", () => {
  const masterKey = "backup-master-key-at-least-32-chars!";

  it("makes 24 words whose keys are stable", () => {
    const kit = createRecoveryKit();
    expect(kit.words).toHaveLength(24);
    const again = kitKeys(kit.words.join("  ").toUpperCase());
    expect(again.kitId).toBe(kit.kitId);
    expect(Buffer.from(again.publicKey).equals(Buffer.from(kit.publicKey))).toBe(true);
    expect(() => kitKeys([...kit.words].reverse())).toThrow(/valid Recovery Kit/);
  });

  it("opens a backup with the words alone, and with the vault key", () => {
    const kit = createRecoveryKit();
    const raw = Buffer.from("-- dump with kit");
    const enc = encryptBackupBuffer(raw, masterKey, { kitId: kit.kitId, publicKey: kit.publicKey });
    expect(enc.kitId).toBe(kit.kitId);
    expect(decryptBackupWithKit(enc.buffer, kit.words).rawData.equals(raw)).toBe(true);
    expect(decryptBackupBuffer(enc.buffer, masterKey).rawData.equals(raw)).toBe(true);
    expect(() => decryptBackupWithKit(enc.buffer, createRecoveryKit().words)).toThrow(/locked to/);
    expect(() => decryptBackupBuffer(enc.buffer, "a-different-master-key-of-32-chars")).toThrow();
  });

  it("says so when a backup predates the kit", () => {
    const enc = encryptBackupBuffer(Buffer.from("old"), masterKey);
    expect(() => decryptBackupWithKit(enc.buffer, createRecoveryKit().words)).toThrow(/before you had a Recovery Kit/);
  });
});
