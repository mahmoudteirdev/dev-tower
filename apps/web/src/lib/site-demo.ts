import type { CommandCenterData } from "@/components/CommandCenterView";

/**
 * Made-up projects for the landing page's Command Center. Nothing here comes
 * from a database: the hero shows what the product looks like, not anyone's data.
 */
const project = (
  slug: string,
  status: "LEAK" | "SHARED HOST" | "DRIFT" | "STALE" | "HEALTHY",
  extra: { driftKeys?: string[]; failed?: boolean; when?: string },
) => ({
  slug,
  name: slug,
  leak: status === "LEAK",
  status,
  driftKeys: extra.driftKeys ?? [],
  backups: { last: { when: extra.when ?? "6 h ago", failed: !!extra.failed }, stale: false },
});

const TONE = { LEAK: "danger", "SHARED HOST": "danger", DRIFT: "warn", STALE: "warn", HEALTHY: "ok" } as const;

const projects = [
  project("shop-api", "LEAK", {}),
  project("blog-cms", "SHARED HOST", {}),
  project("portfolio", "SHARED HOST", { when: "1 d ago" }),
  project("status-bot", "DRIFT", { driftKeys: ["STRIPE_WEBHOOK_SECRET", "RESEND_API_KEY"] }),
  project("recipes-app", "STALE", { failed: true, when: "2 d ago" }),
  project("invoice-tool", "HEALTHY", {}),
];

const hosting: Record<string, [string, string[], string[], number]> = {
  "shop-api": ["Vercel", ["Neon"], ["Stripe", "Resend"], 9],
  "blog-cms": ["Cloudflare", ["Neon"], [], 4],
  portfolio: ["Vercel", ["Neon"], [], 3],
  "status-bot": ["Vercel", ["Upstash"], ["Stripe", "Resend"], 6],
  "recipes-app": ["Vercel", ["Supabase"], [], 5],
  "invoice-tool": ["Cloudflare", ["Neon"], ["Stripe"], 7],
};

export const DEMO_COMMAND_CENTER: CommandCenterData = {
  projects,
  rows: projects.map((p) => {
    const [host, databases, services, keyCount] = hosting[p.slug]!;
    return {
      slug: p.slug,
      name: p.name,
      hosting: host,
      databases,
      services,
      keyCount,
      driftCount: p.driftKeys.length,
      lastBackup: p.backups.last,
      status: p.status,
      tone: TONE[p.status],
    };
  }),
  sharedHosts: [{ host: "ep-quiet-lake-42.neon.tech", projects: ["blog-cms", "portfolio"] }],
  comingUp: [
    { id: "d1", name: "shop-api.dev", days: 5 },
    { id: "d2", name: "invoice-tool.app", days: 19 },
  ],
  lastScan: "4 min ago",
  databaseCount: 5,
  backups7d: { total: 18, verified: 17, failed: 1 },
};
