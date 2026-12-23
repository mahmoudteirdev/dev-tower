import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Built with BACKUP_ONLY=1 it's the backup server (lib/backup-server): nothing else on it answers.
  async rewrites() {
    return { beforeFiles: process.env.BACKUP_ONLY ? [{ source: "/:path((?!api/backup-server$).*)", destination: "/_none" }] : [], afterFiles: [], fallback: [] };
  },
  transpilePackages: [
    "@dev-tower/core",
    "@dev-tower/backup",
    "@dev-tower/ai",
    "@dev-tower/design-tokens",
  ],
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
