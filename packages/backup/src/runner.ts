import { decryptBackupBuffer, encryptBackupBuffer } from "./encryptor.js";
import type { BackupArtifactMetadata, BackupStorageDriver, UploadedBackupResult } from "./types.js";

export interface RunEncryptedBackupParams {
  projectId: string;
  resourceName: string;
  rawDump: Buffer;
  masterKey: string;
  drivers: BackupStorageDriver[];
  timestamp?: Date;
}

/**
 * Encrypts a database snapshot locally and uploads it to all configured storage drivers (S3, Google Drive).
 */
export async function runEncryptedBackup(
  params: RunEncryptedBackupParams,
): Promise<UploadedBackupResult[]> {
  const ts = (params.timestamp ?? new Date()).toISOString().replace(/[:.]/g, "-");
  const filename = `${params.projectId}_${params.resourceName}_${ts}.dtbk.enc`;
  const objectKey = `devtower/${params.projectId}/${filename}`;

  const encrypted = encryptBackupBuffer(params.rawDump, params.masterKey);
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

  const results: UploadedBackupResult[] = [];
  for (const driver of params.drivers) {
    const uploaded = await driver.upload(objectKey, encrypted.buffer, metadata);
    results.push(uploaded);
  }
  return results;
}

/**
 * Restore drill: downloads an encrypted backup from S3/Drive, decrypts it, and verifies its SHA-256 matches.
 */
export async function verifyRestoreDrill(
  driver: BackupStorageDriver,
  remoteKeyOrId: string,
  expectedSha256: string,
  masterKey: string,
): Promise<{ verified: boolean; restoredBytes: number; sha256: string }> {
  const encryptedBuffer = await driver.download(remoteKeyOrId);
  const { rawData, plaintextSha256 } = decryptBackupBuffer(encryptedBuffer, masterKey);
  return {
    verified: plaintextSha256 === expectedSha256,
    restoredBytes: rawData.byteLength,
    sha256: plaintextSha256,
  };
}
