import { x25519 } from "@noble/curves/ed25519.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { generateMnemonic, mnemonicToEntropy, validateMnemonic } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english.js";

/**
 * Recovery Kit keys. Runs in the browser and in Node: the 24 words are made
 * and shown on the user's device; Dev Tower only ever receives the public key,
 * so backups can be locked to the kit but only the words can unlock them.
 */

const KIT_INFO = new TextEncoder().encode("dev-tower recovery kit v1");

export interface RecoveryKitKeys {
  /** X25519 private key. Never leaves the device that holds the words. */
  privateKey: Uint8Array;
  publicKey: Uint8Array;
  /** Short public label, e.g. kit_7f3a92c1e04b. */
  kitId: string;
}

export function normalizeKitWords(words: string[] | string) {
  const list = typeof words === "string" ? words.split(/\s+/) : words;
  return list.map((w) => w.trim().toLowerCase()).filter(Boolean);
}

/** Keys from the 24 words. Throws when the words aren't a valid kit (typo or wrong order). */
export function kitKeys(words: string[] | string): RecoveryKitKeys {
  const phrase = normalizeKitWords(words).join(" ");
  if (!validateMnemonic(phrase, wordlist)) {
    throw new Error("Those words aren't a valid Recovery Kit. Check each word and their order.");
  }
  const privateKey = hkdf(sha256, mnemonicToEntropy(phrase, wordlist), undefined, KIT_INFO, 32);
  const publicKey = x25519.getPublicKey(privateKey);
  return { privateKey, publicKey, kitId: kitIdFor(publicKey) };
}

export function kitIdFor(publicKey: Uint8Array) {
  return `kit_${bytesToHex(sha256(publicKey)).slice(0, 12)}`;
}

/** A new kit: 24 words (256 bits) and their keys. */
export function createRecoveryKit(): RecoveryKitKeys & { words: string[] } {
  const words = generateMnemonic(wordlist, 256).split(" ");
  return { words, ...kitKeys(words) };
}
