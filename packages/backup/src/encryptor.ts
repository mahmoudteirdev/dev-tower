import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import { deriveVaultKey, sha256Hex } from "@dev-tower/core";

const HEADER_MAGIC = "DTBK1";

export interface EncryptedBackupEnvelope {
  magic: typeof HEADER_MAGIC;
  salt: string;
  iv: string;
  tag: string;
  plaintextSha256: string;
  plaintextBytes: number;
  ciphertextBase64: string;
}

export interface BackupEncryptionResult {
  buffer: Buffer;
  plaintextSha256: string;
  ciphertextSha256: string;
  plaintextBytes: number;
  encryptedBytes: number;
}

/**
 * Compresses raw SQL/snapshot bytes with gzip and encrypts them locally with AES-256-GCM before upload.
 */
export function encryptBackupBuffer(rawData: Buffer, masterKey: string): BackupEncryptionResult {
  const plaintextSha256 = sha256Hex(rawData);
  const compressed = gzipSync(rawData, { level: 9 });

  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = deriveVaultKey(masterKey, salt);

  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(compressed), cipher.final()]);
  const tag = cipher.getAuthTag();

  const envelope: EncryptedBackupEnvelope = {
    magic: HEADER_MAGIC,
    salt: salt.toString("base64url"),
    iv: iv.toString("base64url"),
    tag: tag.toString("base64url"),
    plaintextSha256,
    plaintextBytes: rawData.byteLength,
    ciphertextBase64: encrypted.toString("base64"),
  };

  const outBuffer = Buffer.from(JSON.stringify(envelope), "utf8");
  return {
    buffer: outBuffer,
    plaintextSha256,
    ciphertextSha256: sha256Hex(outBuffer),
    plaintextBytes: rawData.byteLength,
    encryptedBytes: outBuffer.byteLength,
  };
}

/**
 * Decrypts, gunzips, and verifies the SHA-256 integrity digest of a backup envelope.
 */
export function decryptBackupBuffer(
  encryptedBuffer: Buffer,
  masterKey: string,
): { rawData: Buffer; plaintextSha256: string } {
  const envelope = JSON.parse(encryptedBuffer.toString("utf8")) as EncryptedBackupEnvelope;
  if (envelope.magic !== HEADER_MAGIC) {
    throw new Error("Invalid backup archive header.");
  }

  const salt = Buffer.from(envelope.salt, "base64url");
  const iv = Buffer.from(envelope.iv, "base64url");
  const tag = Buffer.from(envelope.tag, "base64url");
  const ciphertext = Buffer.from(envelope.ciphertextBase64, "base64");
  const key = deriveVaultKey(masterKey, salt);

  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);

  const compressed = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  const rawData = gunzipSync(compressed);
  const actualSha = sha256Hex(rawData);

  if (actualSha !== envelope.plaintextSha256) {
    throw new Error("Backup SHA-256 integrity verification failed.");
  }

  return { rawData, plaintextSha256: actualSha };
}
