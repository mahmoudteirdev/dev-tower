import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import type { BackupArtifactMetadata, BackupStorageDriver, UploadedBackupResult } from "../types";

/** Writes encrypted archives to a folder on this machine. For development and self-hosting. */
export class LocalFolderBackupDriver implements BackupStorageDriver {
  readonly target = "local" as const;
  readonly root: string;

  constructor(root: string) {
    this.root = resolve(root);
  }

  private pathFor(objectKey: string) {
    const path = resolve(join(this.root, objectKey));
    if (!path.startsWith(this.root + sep)) throw new Error(`Backup key escapes the backup folder: ${objectKey}`);
    return path;
  }

  async upload(objectKey: string, encryptedPayload: Buffer, metadata: BackupArtifactMetadata): Promise<UploadedBackupResult> {
    const path = this.pathFor(objectKey);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, encryptedPayload);
    return { target: this.target, remoteKey: objectKey, uploadedAt: new Date().toISOString(), metadata };
  }

  async download(remoteKey: string): Promise<Buffer> {
    return readFile(this.pathFor(remoteKey));
  }
}
