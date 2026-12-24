export type BackupTargetType = "local" | "s3" | "google_drive";

export interface BackupArtifactMetadata {
  projectId: string;
  resourceName: string;
  filename: string;
  createdAt: string;
  plaintextSha256: string;
  ciphertextSha256: string;
  plaintextBytes: number;
  encryptedBytes: number;
}

export interface UploadedBackupResult {
  target: BackupTargetType;
  remoteKey: string;
  remoteId?: string;
  uploadedAt: string;
  metadata: BackupArtifactMetadata;
}

export interface BackupStorageDriver {
  readonly target: BackupTargetType;
  upload(
    objectKey: string,
    encryptedPayload: Buffer,
    metadata: BackupArtifactMetadata,
    timeoutMs?: number,
  ): Promise<UploadedBackupResult>;
  download(remoteKeyOrId: string, timeoutMs?: number): Promise<Buffer>;
}
