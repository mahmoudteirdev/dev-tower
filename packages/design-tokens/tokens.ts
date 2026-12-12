export const devTowerTokens = {
  colors: {
    bg: {
      canvas: "#090B0F",
      surface: "#11141B",
      elevated: "#181C26",
    },
    border: {
      subtle: "#232836",
      strong: "#32394C",
    },
    text: {
      primary: "#F3F5F9",
      secondary: "#9BA3B5",
      muted: "#646D82",
    },
    accent: {
      primary: "#6366F1",
      hover: "#818CF8",
    },
    status: {
      healthy: "#10B981",
      warning: "#F59E0B",
      critical: "#EF4444",
      redacted: "#06B6D4",
    },
    entity: {
      postgres: "#34D399",
      redis: "#FB7185",
      vercel: "#E2E8F0",
      cloudflare: "#FB923C",
      storage: "#60A5FA",
      ai: "#A78BFA",
      mcp: "#2DD4BF",
    },
  },
  radii: {
    control: 6,
    card: 10,
    modal: 14,
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    xxl: 32,
  },
  touchTargetMin: 44,
} as const;

export type DevTowerTokens = typeof devTowerTokens;
