import type { BackupArtifactMetadata, BackupStorageDriver, UploadedBackupResult } from "../types";
import { TRANSFER_MS, withTimeout } from "../timeout";

export interface GoogleDriveDriverConfig {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  folderId?: string;
  fetchImpl?: typeof fetch;
}

/** For Google's small answers: a token, a new folder, a delete. */
const CALL_MS = 15_000;

/** Google no longer accepts the refresh token: it expired, or access was removed in the Google account. */
export const DRIVE_ACCESS_ENDED = "Google Drive access expired or was removed";

/**
 * Google Drive REST v3 encrypted backup driver using OAuth2 refresh tokens.
 */
export class GoogleDriveBackupDriver implements BackupStorageDriver {
  readonly target = "google_drive" as const;
  private readonly config: GoogleDriveDriverConfig;
  private readonly fetchFn: typeof fetch;

  constructor(config: GoogleDriveDriverConfig) {
    this.config = config;
    this.fetchFn = config.fetchImpl ?? fetch;
  }

  private async getAccessToken(): Promise<string> {
    const body = new URLSearchParams({
      client_id: this.config.clientId,
      client_secret: this.config.clientSecret,
      refresh_token: this.config.refreshToken,
      grant_type: "refresh_token",
    });

    return withTimeout("Signing in to Google", CALL_MS, async (signal) => {
      const res = await this.fetchFn("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
        signal,
      });
      if (!res.ok) {
        const { error } = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(error === "invalid_grant" ? DRIVE_ACCESS_ENDED : `Google OAuth token exchange failed (${res.status})`);
      }
      const json = (await res.json()) as { access_token?: string };
      if (!json.access_token) {
        throw new Error("Missing access_token from Google OAuth response.");
      }
      return json.access_token;
    });
  }

  async upload(
    objectKey: string,
    encryptedPayload: Buffer,
    metadata: BackupArtifactMetadata,
    timeoutMs = TRANSFER_MS,
  ): Promise<UploadedBackupResult> {
    const token = await this.getAccessToken();
    const boundary = `devtower-${Date.now()}`;
    const driveMetadata = {
      name: objectKey.replaceAll("/", "_"),
      parents: this.config.folderId ? [this.config.folderId] : undefined,
      appProperties: {
        projectId: metadata.projectId,
        plaintextSha256: metadata.plaintextSha256,
      },
    };

    const part1 =
      `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${JSON.stringify(driveMetadata)}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: application/octet-stream\r\n\r\n`;
    const part2 = `\r\n--${boundary}--`;

    const multipartBody = Buffer.concat([
      Buffer.from(part1, "utf8"),
      encryptedPayload,
      Buffer.from(part2, "utf8"),
    ]);

    const uploaded = await withTimeout("The Google Drive upload", timeoutMs, async (signal) => {
      const res = await this.fetchFn(
        "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": `multipart/related; boundary=${boundary}`,
          },
          body: multipartBody,
          signal,
        },
      );

      if (!res.ok) {
        throw new Error(`Google Drive upload failed (${res.status})`);
      }
      return (await res.json()) as { id: string; name?: string };
    });

    return {
      target: this.target,
      remoteKey: objectKey,
      remoteId: uploaded.id,
      uploadedAt: new Date().toISOString(),
      metadata,
    };
  }

  async download(fileId: string, timeoutMs = TRANSFER_MS): Promise<Buffer> {
    const token = await this.getAccessToken();
    return withTimeout("The Google Drive download", timeoutMs, async (signal) => {
      const res = await this.fetchFn(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
        {
          headers: { Authorization: `Bearer ${token}` },
          signal,
        },
      );
      if (!res.ok) {
        throw new Error(`Google Drive download failed (${res.status})`);
      }
      const arr = await res.arrayBuffer();
      return Buffer.from(arr);
    });
  }

  /** Deletes a file this app created (a connection test cleans up after itself). */
  async remove(fileId: string) {
    const token = await this.getAccessToken();
    await this.fetchFn(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(CALL_MS),
    });
  }

  /** The folder backups go in; made once, when the account is connected. */
  async createFolder(name: string) {
    const token = await this.getAccessToken();
    return withTimeout("Making the Google Drive folder", CALL_MS, async (signal) => {
      const res = await this.fetchFn("https://www.googleapis.com/drive/v3/files", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder" }),
        signal,
      });
      if (!res.ok) throw new Error(`Google Drive folder failed (${res.status})`);
      return ((await res.json()) as { id: string }).id;
    });
  }
}
