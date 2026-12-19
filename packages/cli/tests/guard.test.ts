import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { addedLines, canAllow, envFileFinding, isAllowed, isEnvFile, scanLines, vaultMatcher, type GuardRules } from "../src/guard/detect";
import { envEntries, slugify } from "../src/scan";

const salt = "test-salt";
const fp = (value: string) => createHmac("sha256", salt).update(value).digest("hex");
const rules: GuardRules = {
  salt,
  minLength: 8,
  fingerprints: [
    { f: fp("whsec_realvaultvalue_0123456789"), key: "STRIPE_WEBHOOK_SECRET", project: "shop", environment: "production" },
    { f: fp("postgres://app:S3cretPw@db.example.com/shop"), key: "DATABASE_URL", project: "shop", environment: "local" },
  ],
};
const match = vaultMatcher(rules);
// Built at runtime so the repo holds no key-shaped literal (Stripe's public docs test key).
const docsKey = ["sk", "test", "4eC39HqLyjWDarjtT1zdp7dc"].join("_");

describe("dt guard detection", () => {
  it("finds a real vault value by fingerprint, whatever the surrounding code", () => {
    const [f] = scanLines("src/pay.ts", [{ n: 14, text: `const secret = "whsec_realvaultvalue_0123456789";` }], match);
    expect(f).toMatchObject({ kind: "vault", rule: "STRIPE_WEBHOOK_SECRET", line: 14, preview: "whsec_r…" });
    expect(canAllow(f!)).toBe(false);
    expect(JSON.stringify(f)).not.toContain("realvaultvalue");
  });

  it("finds a vault value on the right side of KEY=value", () => {
    const [f] = scanLines("notes.txt", [{ n: 1, text: "DATABASE_URL=postgres://app:S3cretPw@db.example.com/shop" }], match);
    expect(f?.rule).toBe("DATABASE_URL");
  });

  it("flags known formats that aren't in the vault, and those can be allowed", () => {
    const [f] = scanLines("tests/fixtures/stripe.json", [{ n: 3, text: `"key": "${docsKey}"` }], match);
    expect(f).toMatchObject({ kind: "pattern", rule: "stripe-key" });
    expect(canAllow(f!)).toBe(true);
  });

  it("leaves placeholders and ordinary code alone", () => {
    const lines = [
      `const url = process.env.DATABASE_URL;`,
      `DATABASE_URL="postgres://user:password@localhost:5432/app"`,
      `const demo = "sk_test_DEMO-not-a-real-key";`,
    ].map((text, i) => ({ n: i + 1, text }));
    expect(scanLines("a.ts", lines, match)).toEqual([]);
  });

  it("treats .env files as env files but not the examples", () => {
    expect([".env", ".env.local", "apps/web/.env.production"].every(isEnvFile)).toBe(true);
    expect([".env.example", ".env.sample", "env.ts", ".environment"].some(isEnvFile)).toBe(false);
    const f = envFileFinding(".env.local", "# c\nSTRIPE_WEBHOOK_SECRET=whsec_realvaultvalue_0123456789\nPORT=3000\n", match);
    expect(f.vaultValues).toBe(1);
    expect(canAllow(f)).toBe(false);
  });

  it("re-checks an allowed line once its text changes", () => {
    const text = `"key": "${docsKey}"`;
    const [f] = scanLines("fx.json", [{ n: 3, text }], match);
    const allow = [{ file: "fx.json", rule: f!.rule, lineHash: f!.lineHash, reason: "docs key", at: "" }];
    expect(isAllowed(f!, allow)).toBe(true);
    const [moved] = scanLines("fx.json", [{ n: 9, text }], match);
    expect(isAllowed(moved!, allow)).toBe(true);
    const [changed] = scanLines("fx.json", [{ n: 3, text: `"key": "${docsKey.slice(0, -2)}XX"` }], match);
    expect(isAllowed(changed!, allow)).toBe(false);
  });

  it("reads added lines and their numbers from git diff -U0", () => {
    const diff = [
      "diff --git a/src/pay.ts b/src/pay.ts",
      "--- a/src/pay.ts",
      "+++ b/src/pay.ts",
      "@@ -13,0 +14,2 @@ export",
      "+const a = 1;",
      "+++ not a header",
      "diff --git a/old.ts b/old.ts",
      "--- a/old.ts",
      "+++ /dev/null",
      "@@ -1 +0,0 @@",
      "-gone",
    ].join("\n");
    expect([...addedLines(diff)]).toEqual([
      [
        "src/pay.ts",
        [
          { n: 14, text: "const a = 1;" },
          { n: 15, text: "++ not a header" },
        ],
      ],
    ]);
  });
});

describe("dt scan", () => {
  it("slugs package names", () => {
    expect(slugify("@acme/Shop API")).toBe("shop-api");
  });

  it("returns nothing for a folder without env files", () => {
    expect(envEntries("./definitely-missing-folder")).toEqual([]);
  });
});
