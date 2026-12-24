import { GetObjectCommand, PutObjectCommand, S3Client, type S3ClientConfig } from "@aws-sdk/client-s3";
import type { BackupArtifactMetadata, BackupStorageDriver, UploadedBackupResult } from "../types";
import { TRANSFER_MS, withTimeout } from "../timeout";

export interface S3DriverConfig {
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  endpoint?: string;
  /** Connection rules, e.g. an https agent that refuses private addresses. */
  requestHandler?: S3ClientConfig["requestHandler"];
  client?: Pick<S3Client, "send">;
}

/**
 * AWS S3 (and S3-compatible R2/MinIO/B2) encrypted backup storage driver.
 */
export class S3BackupDriver implements BackupStorageDriver {
  readonly target = "s3" as const;
  private readonly bucket: string;
  private readonly client: Pick<S3Client, "send">;

  constructor(config: S3DriverConfig) {
    this.bucket = config.bucket;
    this.client =
      config.client ??
      new S3Client({
        region: config.region,
        endpoint: config.endpoint || undefined,
        forcePathStyle: Boolean(config.endpoint),
        requestHandler: config.requestHandler ?? { connectionTimeout: 10_000 },
        credentials: {
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
        },
      });
  }

  async upload(
    objectKey: string,
    encryptedPayload: Buffer,
    metadata: BackupArtifactMetadata,
    timeoutMs = TRANSFER_MS,
  ): Promise<UploadedBackupResult> {
    await withTimeout("The S3 upload", timeoutMs, (abortSignal) =>
      this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: objectKey,
          Body: encryptedPayload,
          ContentType: "application/octet-stream",
          Metadata: {
            "devtower-project": metadata.projectId,
            "devtower-sha256": metadata.plaintextSha256,
          },
        }),
        { abortSignal },
      ),
    );

    return {
      target: this.target,
      remoteKey: objectKey,
      uploadedAt: new Date().toISOString(),
      metadata,
    };
  }

  async download(remoteKey: string, timeoutMs = TRANSFER_MS): Promise<Buffer> {
    return withTimeout("The S3 download", timeoutMs, async (abortSignal) => {
      const res = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: remoteKey,
        }),
        { abortSignal },
      );
      if (!res.Body) {
        throw new Error(`Empty S3 body for key: ${remoteKey}`);
      }
      const bytes = await res.Body.transformToByteArray();
      return Buffer.from(bytes);
    });
  }
}
