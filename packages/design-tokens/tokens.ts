// Generated from Dev-Tower/tokens/tokens.json. Keys match the CSS variables in tokens.css 1:1.
export const devTowerTokens = {
  color: {
    dark: {
      "bg": "#0e1013",
      "surface": "#15181d",
      "surface-raised": "#1c2027",
      "surface-sunken": "#0a0b0d",
      "line": "#262b33",
      "line-control": "#5f6874",
      "ink": "#e8eaed",
      "ink-muted": "#a3abb6",
      "ink-subtle": "#848d99",
      "beacon": "#ffa62b",
      "on-beacon": "#1d1200",
      "beacon-ink": "#ffb547",
      "beacon-soft": "#2e2210",
      "focus-ring": "#ffa62b",
      "ok": "#6cb4ff",
      "ok-soft": "#13243a",
      "warn": "#f2d04b",
      "warn-soft": "#2e2810",
      "danger": "#ff6b63",
      "danger-soft": "#3a1716",
      "on-danger": "#1a0504",
      "vault": "#b8a4ff",
      "vault-soft": "#231d3d",
      "env-local": "{ink-muted}",
      "env-preview": "{ok}",
      "env-production": "{beacon-ink}",
    },
    light: {
      "bg": "#f4f5f7",
      "surface": "#ffffff",
      "surface-raised": "#fbfbfc",
      "surface-sunken": "#eceef1",
      "line": "#e1e4e8",
      "line-control": "#7e8692",
      "ink": "#14171c",
      "ink-muted": "#4f5763",
      "ink-subtle": "#646c79",
      "beacon": "#f29100",
      "on-beacon": "#1d1200",
      "beacon-ink": "#9a4a00",
      "beacon-soft": "#fff1dc",
      "focus-ring": "#b35a00",
      "ok": "#1f64c4",
      "ok-soft": "#e6f0fc",
      "warn": "#7d5900",
      "warn-soft": "#fff6d6",
      "danger": "#c42f28",
      "danger-soft": "#fdeceb",
      "on-danger": "#ffffff",
      "vault": "#6447d1",
      "vault-soft": "#f0ecfd",
      "env-local": "{ink-muted}",
      "env-preview": "{ok}",
      "env-production": "{beacon-ink}",
    },
  },
  font: {
    sans: "\"Geist\", ui-sans-serif, system-ui, -apple-system, \"Segoe UI\", sans-serif",
    mono: "\"Geist Mono\", ui-monospace, \"SF Mono\", Menlo, Consolas, monospace",
  },
  type: {
    "display": {
      "fontSize": "40px",
      "lineHeight": "44px",
      "fontWeight": 600,
      "letterSpacing": "-0.02em",
      "family": "sans"
    },
    "title": {
      "fontSize": "24px",
      "lineHeight": "32px",
      "fontWeight": 600,
      "letterSpacing": "-0.01em",
      "family": "sans"
    },
    "heading": {
      "fontSize": "18px",
      "lineHeight": "26px",
      "fontWeight": 600,
      "family": "sans"
    },
    "subheading": {
      "fontSize": "15px",
      "lineHeight": "22px",
      "fontWeight": 600,
      "family": "sans"
    },
    "body": {
      "fontSize": "14px",
      "lineHeight": "22px",
      "fontWeight": 400,
      "family": "sans"
    },
    "body-sm": {
      "fontSize": "13px",
      "lineHeight": "20px",
      "fontWeight": 400,
      "family": "sans"
    },
    "label": {
      "fontSize": "12px",
      "lineHeight": "16px",
      "fontWeight": 500,
      "letterSpacing": "0.02em",
      "family": "sans"
    },
    "metric": {
      "fontSize": "28px",
      "lineHeight": "32px",
      "fontWeight": 500,
      "letterSpacing": "-0.02em",
      "family": "mono"
    },
    "code": {
      "fontSize": "13px",
      "lineHeight": "20px",
      "fontWeight": 400,
      "family": "mono"
    },
    "code-sm": {
      "fontSize": "12px",
      "lineHeight": "18px",
      "fontWeight": 400,
      "family": "mono"
    }
  },
  space: {
    "space-1": 4,
    "space-2": 8,
    "space-3": 12,
    "space-4": 16,
    "space-6": 24,
    "space-8": 32,
    "space-12": 48,
  },
  radius: {
    "radius-sm": 4,
    "radius-md": 6,
    "radius-lg": 10,
    "radius-full": 999,
  },
  control: {
    "control-sm": 28,
    "control-md": 36,
    "control-touch": 44,
  },
} as const;

export type DevTowerTokens = typeof devTowerTokens;
export type ColorToken = keyof typeof devTowerTokens.color.dark;
