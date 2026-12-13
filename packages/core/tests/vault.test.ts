import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, sha256Hex } from "../src/crypto/vault.js";

describe("AES-256-GCM Vault Crypto", () => {
  const masterKey = "super-strong-master-key-32-bytes!";

  it("encrypts and decrypts secrets round-trip with unique ciphertext per call", () => {
    const secret = "postgres://admin:s3cr3t@ep-cool-pine.neon.tech/neondb";
    const enc1 = encryptSecret(secret, masterKey);
    const enc2 = encryptSecret(secret, masterKey);

    expect(enc1).not.toEqual(enc2);
    expect(enc1).not.toContain("s3cr3t");
    expect(decryptSecret(enc1, masterKey)).toBe(secret);
    expect(decryptSecret(enc2, masterKey)).toBe(secret);
  });

  it("rejects wrong master key or tampered ciphertext", () => {
    const enc = encryptSecret("sk_live_abc123", masterKey);
    expect(() => decryptSecret(enc, "wrong-master-key-123456")).toThrow();

    const parsed = JSON.parse(enc);
    parsed.tag = Buffer.from("tamperedtag12345").toString("base64url");
    expect(() => decryptSecret(JSON.stringify(parsed), masterKey)).toThrow();
  });

  it("round-trips an empty value (e.g. SENTRY_DSN= in .env.example)", () => {
    const enc = encryptSecret("", masterKey);
    expect(JSON.parse(enc).ciphertext).toBe("");
    expect(decryptSecret(enc, masterKey)).toBe("");
  });

  it("computes deterministic sha256 hashes", () => {
    expect(sha256Hex("hello")).toBe(sha256Hex("hello"));
    expect(sha256Hex("hello")).not.toBe(sha256Hex("world"));
  });
});
