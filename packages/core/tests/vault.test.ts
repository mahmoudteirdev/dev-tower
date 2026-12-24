import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, isSlowFormat, sha256Hex } from "../src/crypto/vault.js";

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

  it("opens hundreds of values without making anyone wait", () => {
    const stored = Array.from({ length: 200 }, (_, i) => encryptSecret(`value-${i}`, masterKey));
    const started = performance.now();
    expect(stored.map((s) => decryptSecret(s, masterKey))[199]).toBe("value-199");
    expect(performance.now() - started).toBeLessThan(1000);
    expect(stored.some(isSlowFormat)).toBe(false);
  });

  // Fixed samples, made outside this package. If one stops opening, values already stored are lost.
  it.each([
    [1, '{"v":1,"salt":"BwcHBwcHBwcHBwcHBwcHBw","iv":"CQkJCQkJCQkJCQkJ","tag":"bQzmAY0Z_lt3wnQAJBsX4Q","ciphertext":"40NuxvgkOFdlmnjUZjuiptrvcF2X"}'],
    [2, '{"v":2,"salt":"BwcHBwcHBwcHBwcHBwcHBw","iv":"CQkJCQkJCQkJCQkJ","tag":"btpFeTN06rg3TVuwDh7SFQ","ciphertext":"-q8Z2ylrXVKQLJ7k6anUzWz3FPDT"}'],
  ])("opens a value stored in format %i, and only with the right key", (v, stored) => {
    expect(isSlowFormat(stored)).toBe(v === 1);
    expect(decryptSecret(stored, masterKey)).toBe("saved-value-for-tests");
    expect(() => decryptSecret(stored, "wrong-master-key-123456")).toThrow();
    // The wrong key before it must not stick.
    expect(decryptSecret(stored, masterKey)).toBe("saved-value-for-tests");
    expect(() => decryptSecret(stored.replace(/"v":\d/, '"v":3'), masterKey)).toThrow("Unsupported");
  });

  it("computes deterministic sha256 hashes", () => {
    expect(sha256Hex("hello")).toBe(sha256Hex("hello"));
    expect(sha256Hex("hello")).not.toBe(sha256Hex("world"));
  });
});
