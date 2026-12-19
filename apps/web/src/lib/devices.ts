import "server-only";

import { randomBytes } from "node:crypto";
import { sha256Hex } from "@dev-tower/core";
import prisma from "./db";

/** A pairing QR lives 120 s, so a photo of one can't be reused. */
export const PAIR_SECONDS = 120;
/** Phones re-pair after 90 days, like the CLI. */
export const MOBILE_TOKEN_DAYS = 90;
export const MOBILE_SCOPES = ["pulse", "alerts", "vault.unlock", "backups"];

/**
 * Dev mail: there's no email provider yet, so security notices go to the
 * server log, like the other dev-only emails.
 */
export function securityEmail(email: string, text: string) {
  console.info(`[dev-tower] Security email to ${email}: ${text} (dev only)`);
}

/** Records a security change in the audit trail (same table as step-up). */
export function securityEvent(userId: string, sessionId: string | null, kind: string, action: string) {
  return prisma.securityEvent.create({ data: { userId, sessionId, kind, action } });
}

/** "Chrome · Windows" from a user agent, for the device list. */
export function browserLabel(userAgent: string | null | undefined) {
  const ua = userAgent ?? "";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : "Browser";
  const os = /iPhone|iPad/.test(ua)
    ? "iOS"
    : /Android/.test(ua)
      ? "Android"
      : /Windows/.test(ua)
        ? "Windows"
        : /Mac OS X/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "unknown OS";
  return `${browser} · ${os}`;
}

export function newMobileToken() {
  const token = `dtw_mobile_${randomBytes(24).toString("base64url")}`;
  return { token, hash: sha256Hex(token) };
}
