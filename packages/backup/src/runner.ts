import { decryptBackupBuffer, encryptBackupBuffer, type RecoveryKitPublicKey } from "./encryptor";
import type { BackupArtifactMetadata, BackupStorageDriver, BackupTargetType } from "./types";

export interface RunEncryptedBackupParams {
  projectId: string;
  resourceName: string;
  rawDump: Buffer;
  masterKey: string;
  drivers: BackupStorageDriver[];
  /** When set, the archive can also be opened with the Recovery Kit words. */
  kit?: RecoveryKitPublicKey | null;
  timestamp?: Date;
  /** Called between encrypting and the first upload. */
  onEncrypted?: () => Promise<void>;
}

export type UploadOutcome =
  | { target: BackupTargetType; ok: true; remoteKey: string; remoteId?: string }
  | { target: BackupTargetType; ok: false; error: string };

/**
 * Encrypts a dump locally, then uploads it to every destination. A failing
 * destination doesn't stop the others; each outcome is reported.
 */
export async function runEncryptedBackup(params: RunEncryptedBackupParams) {
  const ts = (params.timestamp ?? new Date()).toISOString().replace(/[:.]/g, "-");
  const filename = `${params.projectId}_${params.resourceName}_${ts}.dtbk.enc`;
  const objectKey = `devtower/${params.projectId}/${filename}`;

  const encrypted = encryptBackupBuffer(params.rawDump, params.masterKey, params.kit);
  const metadata: BackupArtifactMetadata = {
    projectId: params.projectId,
    resourceName: params.resourceName,
    filename,
    createdAt: new Date().toISOString(),
    plaintextSha256: encrypted.plaintextSha256,
    ciphertextSha256: encrypted.ciphertextSha256,
    plaintextBytes: encrypted.plaintextBytes,
    encryptedBytes: encrypted.encryptedBytes,
  };

  await params.onEncrypted?.();
  const uploads: UploadOutcome[] = [];
  for (const driver of params.drivers) {
    try {
      const up = await driver.upload(objectKey, encrypted.buffer, metadata);
      uploads.push({ target: driver.target, ok: true, remoteKey: up.remoteKey, remoteId: up.remoteId });
    } catch (err) {
      uploads.push({ target: driver.target, ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  }
  return { metadata, kitId: encrypted.kitId, uploads };
}

/** Downloads an archive, decrypts it with the vault key and checks its SHA-256. */
export async function downloadBackup(driver: BackupStorageDriver, remoteKeyOrId: string, expectedSha256: string, masterKey: string) {
  const { rawData, plaintextSha256 } = decryptBackupBuffer(await driver.download(remoteKeyOrId), masterKey);
  if (plaintextSha256 !== expectedSha256) {
    throw new Error(`Downloaded backup hash ${plaintextSha256.slice(0, 8)}… doesn't match the recorded ${expectedSha256.slice(0, 8)}….`);
  }
  return rawData;
}
