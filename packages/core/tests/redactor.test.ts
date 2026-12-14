import { describe, expect, it } from "vitest";
import { redactConnectionUrl, redactEnvValue, redactKnownValues, redactTextForAI } from "../src/security/redactor.js";

describe("Secret Redactor", () => {
  it("extracts Neon host and database while stripping credentials", () => {
    const info = redactConnectionUrl(
      "postgresql://neondb_owner:npg_Secret99@ep-calm-shadow-1234.us-east-2.aws.neon.tech/mahmoud_db?sslmode=require",
    );
    expect(info.provider).toBe("neon");
    expect(info.host).toBe("ep-calm-shadow-1234.us-east-2.aws.neon.tech");
    expect(info.database).toBe("mahmoud_db");
    expect(info.safeUrl).toBe("postgresql://[REDACTED]@ep-calm-shadow-1234.us-east-2.aws.neon.tech/mahmoud_db");
    expect(info.safeUrl).not.toContain("npg_Secret99");
  });

  it("redacts sensitive env keys while preserving safe structure", () => {
    expect(redactEnvValue("RESEND_API_KEY", "re_1234567890abcdef")).toBe("[REDACTED]");
    expect(redactEnvValue("BETTER_AUTH_SECRET", "top-secret-value")).toBe("[REDACTED]");
    expect(
      redactEnvValue("REDIS_URL", "rediss://default:upstashPass123@us1-fly-123.upstash.io:6379"),
    ).toBe("rediss://[REDACTED]@us1-fly-123.upstash.io:6379");
  });

  it("strips inline tokens and credentials from free-form AI context", () => {
    const raw =
      "Error connecting to postgres://user:pass123@db.supabase.co:5432/postgres with key sk_live_abc123456789";
    const clean = redactTextForAI(raw);
    expect(clean).not.toContain("pass123");
    expect(clean).not.toContain("sk_live_abc123456789");
    expect(clean).toContain("db.supabase.co");
    expect(clean).toContain("[REDACTED]");
  });

  it("replaces vault values with the key's name, longest first, and counts each one", () => {
    const known = [
      { key: "API_TOKEN", value: "tok_abc12345" },
      { key: "WEBHOOK_URL", value: "https://hooks.example.com/tok_abc12345/x" },
      { key: "DEBUG", value: "true" },
    ];
    const { text, keys } = redactKnownValues(
      "hook https://hooks.example.com/tok_abc12345/x and tok_abc12345 twice: tok_abc12345, debug true",
      known,
    );
    expect(text).toBe("hook [REDACTED:WEBHOOK_URL] and [REDACTED:API_TOKEN] twice: [REDACTED:API_TOKEN], debug true");
    expect(keys).toEqual(["WEBHOOK_URL", "API_TOKEN", "API_TOKEN"]);
  });
});
