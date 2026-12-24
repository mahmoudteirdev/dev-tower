import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GoogleDriveBackupDriver, runEncryptedBackup, S3BackupDriver, withTimeout, type BackupArtifactMetadata, type BackupStorageDriver } from "../src/index.js";

/** Google's token is answered; everything else never is, or for a GET stops halfway through the file. */
let server: Server;
let base: string;
beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url!.includes("token")) return void res.end(JSON.stringify({ access_token: "t" }));
    if (req.method === "GET") res.writeHead(200, { "content-length": "1000" }).write("half");
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
});

const s3 = () => new S3BackupDriver({ bucket: "b", region: "auto", accessKeyId: "k", secretAccessKey: "s", endpoint: base });
const drive = () =>
  new GoogleDriveBackupDriver({
    clientId: "c", clientSecret: "s", refreshToken: "r",
    fetchImpl: (input, init) => fetch(base + new URL(String(input)).pathname, init),
  });
const metadata = { projectId: "p", plaintextSha256: "x" } as BackupArtifactMetadata;

describe("Storage that never answers", () => {
  it("ends uploads", async () => {
    await expect(s3().upload("k", Buffer.from("dump"), metadata, 200)).rejects.toThrow("The S3 upload timed out.");
    await expect(drive().upload("k", Buffer.from("dump"), metadata, 200)).rejects.toThrow("The Google Drive upload timed out.");
  });

  it("ends downloads that stop halfway", async () => {
    await expect(s3().download("k", 200)).rejects.toThrow("The S3 download timed out.");
    await expect(drive().download("k", 200)).rejects.toThrow("The Google Drive download timed out.");
  });

  it("keeps the copy that did arrive", async () => {
    const good: BackupStorageDriver = {
      target: "google_drive",
      upload: async (remoteKey, _, m) => ({ target: "google_drive", remoteKey, uploadedAt: "", metadata: m }),
      download: async () => Buffer.alloc(0),
    };
    const { uploads } = await runEncryptedBackup({
      projectId: "p", resourceName: "db", rawDump: Buffer.from("dump"), masterKey: "backup-master-key-at-least-32-chars!",
      drivers: [s3(), good], uploadMs: () => 200,
    });
    expect(uploads[0]).toEqual({ target: "s3", ok: false, error: "The S3 upload timed out." });
    expect(uploads[1]!.ok).toBe(true);
  });

  it("leaves other errors as they are", async () => {
    await expect(withTimeout("It", 1000, async () => { throw new Error("403"); })).rejects.toThrow("403");
  });
});
