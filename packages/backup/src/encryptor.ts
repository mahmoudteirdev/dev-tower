import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import { x25519 } from "@noble/curves/ed25519.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { deriveVaultKey, sha256Hex } from "@dev-tower/core";
import { kitKeys } from "./kit";

const HEADER_MAGIC = "DTBK2";
const KIT_WRAP_INFO = new TextEncoder().encode("dev-tower kit wrap v1");

/** A 32-byte data key encrypted with AES-256-GCM (all fields base64url). */
interface KeyWrap {
  iv: string;
  tag: string;
  key: string;
}

/**
 * One backup archive. The dump is gzipped and encrypted with a random data
 * key; that key is locked twice: with the server's vault key (so drills and
 * restores work in the app) and, once a Recovery Kit exists, with the kit's
 * public key (so `dt restore --kit` works without an account).
 */
export interface EncryptedBackupEnvelope {
  magic: typeof HEADER_MAGIC;
  iv: string;
  tag: string;
  plaintextSha256: string;
  plaintextBytes: number;
  vault: KeyWrap & { salt: string };
  kit?: KeyWrap & { kitId: string; epk: string };
  ciphertextBase64: string;
}

export interface BackupEncryptionResult {
  buffer: Buffer;
  plaintextSha256: string;
  ciphertextSha256: string;
  plaintextBytes: number;
  encryptedBytes: number;
  kitId: string | null;
}

export interface RecoveryKitPublicKey {
  kitId: string;
  publicKey: Uint8Array;
}

const b64 = (b: Uint8Array) => Buffer.from(b).toString("base64url");
const unb64 = (s: string) => Buffer.from(s, "base64url");

function seal(key: Uint8Array, plaintext: Uint8Array) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const out = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return { iv: b64(iv), tag: b64(cipher.getAuthTag()), data: out };
}

function open(key: Uint8Array, iv: string, tag: string, data: Uint8Array) {
  const decipher = createDecipheriv("aes-256-gcm", key, unb64(iv));
  decipher.setAuthTag(unb64(tag));
  return Buffer.concat([decipher.update(data), decipher.final()]);
}

function kitWrapKey(shared: Uint8Array, epk: Uint8Array, kitPublicKey: Uint8Array) {
  return hkdf(sha256, shared, Buffer.concat([epk, kitPublicKey]), KIT_WRAP_INFO, 32);
}

/** Gzips and encrypts a dump locally before upload. */
export function encryptBackupBuffer(
  rawData: Buffer,
  masterKey: string,
  kit?: RecoveryKitPublicKey | null,
): BackupEncryptionResult {
  const plaintextSha256 = sha256Hex(rawData);
  const dataKey = randomBytes(32);
  const body = seal(dataKey, gzipSync(rawData, { level: 9 }));

  const salt = randomBytes(16);
  const vaultWrap = seal(deriveVaultKey(masterKey, salt), dataKey);

  let kitWrap: EncryptedBackupEnvelope["kit"];
  if (kit) {
    const eph = x25519.utils.randomSecretKey();
    const epk = x25519.getPublicKey(eph);
    const shared = x25519.getSharedSecret(eph, kit.publicKey);
    const wrap = seal(kitWrapKey(shared, epk, kit.publicKey), dataKey);
    kitWrap = { kitId: kit.kitId, epk: b64(epk), iv: wrap.iv, tag: wrap.tag, key: b64(wrap.data) };
  }

  const envelope: EncryptedBackupEnvelope = {
    magic: HEADER_MAGIC,
    iv: body.iv,
    tag: body.tag,
    plaintextSha256,
    plaintextBytes: rawData.byteLength,
    vault: { salt: b64(salt), iv: vaultWrap.iv, tag: vaultWrap.tag, key: b64(vaultWrap.data) },
    kit: kitWrap,
    ciphertextBase64: body.data.toString("base64"),
  };

  const buffer = Buffer.from(JSON.stringify(envelope), "utf8");
  return {
    buffer,
    plaintextSha256,
    ciphertextSha256: sha256Hex(buffer),
    plaintextBytes: rawData.byteLength,
    encryptedBytes: buffer.byteLength,
    kitId: kit?.kitId ?? null,
  };
}

function parseEnvelope(encryptedBuffer: Buffer) {
  const envelope = JSON.parse(encryptedBuffer.toString("utf8")) as EncryptedBackupEnvelope;
  if (envelope.magic !== HEADER_MAGIC) throw new Error("Invalid backup archive header.");
  return envelope;
}

function openBody(envelope: EncryptedBackupEnvelope, dataKey: Uint8Array) {
  const compressed = open(dataKey, envelope.iv, envelope.tag, Buffer.from(envelope.ciphertextBase64, "base64"));
  const rawData = gunzipSync(compressed);
  const plaintextSha256 = sha256Hex(rawData);
  if (plaintextSha256 !== envelope.plaintextSha256) {
    throw new Error("Backup SHA-256 integrity verification failed.");
  }
  return { rawData, plaintextSha256 };
}

/** Decrypts with the server's vault key, then checks the SHA-256 of the dump. */
export function decryptBackupBuffer(encryptedBuffer: Buffer, masterKey: string) {
  const envelope = parseEnvelope(encryptedBuffer);
  const w = envelope.vault;
  const dataKey = open(deriveVaultKey(masterKey, unb64(w.salt)), w.iv, w.tag, unb64(w.key));
  return openBody(envelope, dataKey);
}

/** Decrypts with the 24 Recovery Kit words alone: no account or server key needed. */
export function decryptBackupWithKit(encryptedBuffer: Buffer, words: string[] | string) {
  const envelope = parseEnvelope(encryptedBuffer);
  const w = envelope.kit;
  if (!w) throw new Error("This backup was made before you had a Recovery Kit.");
  const keys = kitKeys(words);
  if (keys.kitId !== w.kitId) throw new Error(`This backup is locked to ${w.kitId}, not ${keys.kitId}.`);
  const epk = unb64(w.epk);
  const shared = x25519.getSharedSecret(keys.privateKey, epk);
  const dataKey = open(kitWrapKey(shared, epk, keys.publicKey), w.iv, w.tag, unb64(w.key));
  return openBody(envelope, dataKey);
}
