import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const KEY_LEN = 32;
const IV_LEN = 12;
const SALT_LEN = 16;

export interface EncryptedPayload {
  v: 1;
  salt: string;
  iv: string;
  tag: string;
  ciphertext: string;
}

/**
 * Derives a 256-bit symmetric key from a master secret and random salt using scrypt.
 */
export function deriveVaultKey(masterKey: string, salt: Buffer): Buffer {
  if (!masterKey || masterKey.length < 16) {
    throw new Error("VAULT_MASTER_KEY must be at least 16 characters long.");
  }
  return scryptSync(masterKey, salt, KEY_LEN);
}

/**
 * Encrypts plaintext with AES-256-GCM using a unique salt and IV per secret.
 */
export function encryptSecret(plaintext: string, masterKey: string): string {
  const salt = randomBytes(SALT_LEN);
  const iv = randomBytes(IV_LEN);
  const key = deriveVaultKey(masterKey, salt);

  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  const payload: EncryptedPayload = {
    v: 1,
    salt: salt.toString("base64url"),
    iv: iv.toString("base64url"),
    tag: tag.toString("base64url"),
    ciphertext: encrypted.toString("base64url"),
  };

  return JSON.stringify(payload);
}

/**
 * Decrypts an AES-256-GCM encrypted payload produced by encryptSecret.
 */
export function decryptSecret(serialized: string, masterKey: string): string {
  let payload: EncryptedPayload;
  try {
    payload = JSON.parse(serialized) as EncryptedPayload;
  } catch {
    throw new Error("Invalid encrypted payload format.");
  }

  // An empty value encrypts to an empty ciphertext; the tag still authenticates it.
  if (payload.v !== 1 || !payload.salt || !payload.iv || !payload.tag || typeof payload.ciphertext !== "string") {
    throw new Error("Unsupported or incomplete encrypted payload.");
  }

  const salt = Buffer.from(payload.salt, "base64url");
  const iv = Buffer.from(payload.iv, "base64url");
  const tag = Buffer.from(payload.tag, "base64url");
  const ciphertext = Buffer.from(payload.ciphertext, "base64url");
  const key = deriveVaultKey(masterKey, salt);

  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString("utf8");
}

/**
 * Computes a SHA-256 hex digest for integrity verification of backups and secret comparisons.
 */
export function sha256Hex(data: Buffer | string): string {
  return createHash("sha256").update(data).digest("hex");
}
