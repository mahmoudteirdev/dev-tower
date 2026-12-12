export interface DemoResource {
  id: string;
  kind: "database" | "cache" | "hosting" | "storage" | "email";
  provider: "neon" | "supabase" | "upstash" | "vercel" | "cloudflare" | "resend" | "s3" | "google_drive";
  name: string;
  host: string;
  databaseName: string | null;
  safeEndpoint: string;
  status: "HEALTHY" | "WARNING";
  latencyMs: number;
}

export interface DemoEnvEntry {
  id: string;
  key: string;
  localRedacted: string;
  prodRedacted: string;
  status: "match" | "different" | "missing_prod" | "missing_local";
}

export interface DemoProject {
  id: string;
  name: string;
  framework: string;
  hostingPlatform: "vercel" | "cloudflare";
  productionUrl: string;
  envIgnoredInGit: boolean;
  healthStatus: "HEALTHY" | "WARNING";
  latencyMs: number;
  resourceIds: string[];
  envEntries: DemoEnvEntry[];
  latestBackup: {
    target: "s3" | "google_drive";
    status: "VERIFIED" | "FAILED";
    createdAt: string;
    sha256: string;
    sizeKb: number;
  };
  runbook: string[];
}

export const DEMO_RESOURCES: DemoResource[] = [
  {
    id: "res-neon-main",
    kind: "database",
    provider: "neon",
    name: "Neon US-East Primary",
    host: "ep-calm-shadow.us-east-2.aws.neon.tech",
    databaseName: "mahmoud_prod",
    safeEndpoint: "postgresql://[REDACTED]@ep-calm-shadow.us-east-2.aws.neon.tech/mahmoud_prod",
    status: "HEALTHY",
    latencyMs: 28,
  },
  {
    id: "res-supa-store",
    kind: "database",
    provider: "supabase",
    name: "Supabase Commerce DB",
    host: "db.qkzmstore.supabase.co",
    databaseName: "postgres",
    safeEndpoint: "postgresql://[REDACTED]@db.qkzmstore.supabase.co:5432/postgres",
    status: "HEALTHY",
    latencyMs: 41,
  },
  {
    id: "res-upstash-1",
    kind: "cache",
    provider: "upstash",
    name: "Upstash RateLimit Redis",
    host: "us1-fly-ratelimit.upstash.io",
    databaseName: null,
    safeEndpoint: "https://us1-fly-ratelimit.upstash.io",
    status: "HEALTHY",
    latencyMs: 14,
  },
];

export const DEMO_PROJECTS: DemoProject[] = [
  {
    id: "mahmoud-dev",
    name: "mahmoud-dev",
    framework: "Next.js 16",
    hostingPlatform: "vercel",
    productionUrl: "https://mahmoud.dev",
    envIgnoredInGit: true,
    healthStatus: "HEALTHY",
    latencyMs: 92,
    resourceIds: ["res-neon-main", "res-upstash-1"],
    envEntries: [
      {
        id: "sec-1",
        key: "DATABASE_URL",
        localRedacted: "postgresql://[REDACTED]@ep-calm-shadow.us-east-2.aws.neon.tech/mahmoud_dev",
        prodRedacted: "postgresql://[REDACTED]@ep-calm-shadow.us-east-2.aws.neon.tech/mahmoud_prod",
        status: "different",
      },
      {
        id: "sec-2",
        key: "BETTER_AUTH_SECRET",
        localRedacted: "[REDACTED]",
        prodRedacted: "[REDACTED]",
        status: "different",
      },
      {
        id: "sec-3",
        key: "RESEND_API_KEY",
        localRedacted: "[REDACTED]",
        prodRedacted: "[REDACTED]",
        status: "match",
      },
      {
        id: "sec-4",
        key: "UPLOADTHING_TOKEN",
        localRedacted: "[REDACTED]",
        prodRedacted: "—",
        status: "missing_prod",
      },
    ],
    latestBackup: {
      target: "s3",
      status: "VERIFIED",
      createdAt: "2026-12-08 03:00 UTC",
      sha256: "9f86d081884c7d659a2feaa0c55ad015",
      sizeKb: 1420,
    },
    runbook: [
      "npx prisma migrate deploy",
      "dt backup run --project mahmoud-dev --targets s3,google_drive",
      "vercel env pull .env.local",
    ],
  },
  {
    id: "athar-platform",
    name: "athar",
    framework: "Next.js",
    hostingPlatform: "vercel",
    productionUrl: "https://athar.app",
    envIgnoredInGit: true,
    healthStatus: "WARNING",
    latencyMs: 145,
    resourceIds: ["res-neon-main"],
    envEntries: [
      {
        id: "sec-5",
        key: "DATABASE_URL",
        localRedacted: "postgresql://[REDACTED]@ep-calm-shadow.us-east-2.aws.neon.tech/athar",
        prodRedacted: "postgresql://[REDACTED]@ep-calm-shadow.us-east-2.aws.neon.tech/mahmoud_prod",
        status: "different",
      },
    ],
    latestBackup: {
      target: "google_drive",
      status: "VERIFIED",
      createdAt: "2026-12-08 03:05 UTC",
      sha256: "4e07408562bedb8b60ce05c1decfe3ad",
      sizeKb: 890,
    },
    runbook: ["pnpm db:push", "dt env diff --project athar"],
  },
  {
    id: "daleel-workers",
    name: "daleel",
    framework: "Hono + Workers",
    hostingPlatform: "cloudflare",
    productionUrl: "https://api.daleel.io",
    envIgnoredInGit: false,
    healthStatus: "WARNING",
    latencyMs: 64,
    resourceIds: ["res-supa-store", "res-upstash-1"],
    envEntries: [
      {
        id: "sec-6",
        key: "SUPABASE_DB_URL",
        localRedacted: "postgresql://[REDACTED]@db.qkzmstore.supabase.co:5432/postgres",
        prodRedacted: "postgresql://[REDACTED]@db.qkzmstore.supabase.co:5432/postgres",
        status: "match",
      },
    ],
    latestBackup: {
      target: "s3",
      status: "FAILED",
      createdAt: "2026-12-08 03:10 UTC",
      sha256: "—",
      sizeKb: 0,
    },
    runbook: ["wrangler secret list", "dt backup run --project daleel --retry"],
  },
];

/** Signed-in account shown in the shell until auth and workspaces are wired (Step 3+). */
export const DEMO_ACCOUNT = {
  name: "mahmoud",
  initials: "MD",
  workspace: "Personal",
  plan: "Studio",
  workspaceCount: 3,
} as const;
