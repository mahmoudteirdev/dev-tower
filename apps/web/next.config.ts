import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@dev-tower/core",
    "@dev-tower/backup",
    "@dev-tower/ai",
    "@dev-tower/design-tokens",
  ],
  // pg_dump and pg_restore for Vercel (scripts/pg-tools.sh), with the two functions that run them.
  outputFileTracingIncludes: { "/api/backup-work": [".pg/**/*"], "/backups": [".pg/**/*"] },
  // Next notices a lost connection, keeps the blocked page waiting and retries it (components/Offline).
  experimental: { useOffline: true },
  // The phone app's API takes a bearer token only (no cookies), so any origin may
  // call it. Native apps ignore CORS; this is for the app running as Expo web.
  async headers() {
    return [
      {
        source: "/api/mobile/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Access-Control-Allow-Methods", value: "GET, POST, PUT, OPTIONS" },
          { key: "Access-Control-Allow-Headers", value: "authorization, content-type" },
        ],
      },
    ];
  },
};

export default nextConfig;
