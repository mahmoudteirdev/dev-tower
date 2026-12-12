import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@dev-tower/core",
    "@dev-tower/backup",
    "@dev-tower/ai",
    "@dev-tower/design-tokens",
  ],
};

export default nextConfig;
