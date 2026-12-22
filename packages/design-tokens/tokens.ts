// Same names and values as the CSS variables in tokens.css. Change both together.
export const devTowerTokens = {
  color: {
    dark: {
      "bg": "#17282d",
      "surface": "#20353b",
      "surface-raised": "#2a4249",
      "surface-sunken": "#102024",
      "line": "#38515a",
      "line-control": "#789097",
      "ink": "#edf3f2",
      "ink-muted": "#b9c8c8",
      "ink-subtle": "#a3b5b7",
      "accent": "#a5d8e6",
      "on-accent": "#0e2127",
      "accent-soft": "#2b4c57",
      "focus-ring": "#a5d8e6",
      "ok": "#8ed6a3",
      "ok-soft": "#1f4336",
      "warn": "#f0cd6a",
      "warn-soft": "#46411f",
      "danger": "#ff9d8f",
      "danger-soft": "#54302f",
      "on-danger": "#2a0f0b",
      // Old names, kept until every screen has moved to the new ones (redesign stage R9).
      "beacon": "#a5d8e6",
      "on-beacon": "#0e2127",
      "beacon-ink": "#a5d8e6",
      "beacon-soft": "#2b4c57",
      "vault": "#edf3f2",
      "vault-soft": "#2a4249",
      "env-local": "{ink-muted}",
      "env-preview": "{ok}",
      "env-production": "{accent}",
    },
    light: {
      "bg": "#dfe7e7",
      "surface": "#f8fafa",
      "surface-raised": "#ffffff",
      "surface-sunken": "#d2dcdd",
      "line": "#bccacb",
      "line-control": "#657a80",
      "ink": "#13262b",
      "ink-muted": "#42565b",
      "ink-subtle": "#4d6066",
      "accent": "#0d566e",
      "on-accent": "#ffffff",
      "accent-soft": "#c5dde4",
      "focus-ring": "#0d566e",
      "ok": "#1d6638",
      "ok-soft": "#d3e8d9",
      "warn": "#7a5200",
      "warn-soft": "#f3e3b8",
      "danger": "#b0291c",
      "danger-soft": "#f6d6d1",
      "on-danger": "#ffffff",
      // Old names, kept until every screen has moved to the new ones (redesign stage R9).
      "beacon": "#0d566e",
      "on-beacon": "#ffffff",
      "beacon-ink": "#0d566e",
      "beacon-soft": "#c5dde4",
      "vault": "#13262b",
      "vault-soft": "#ffffff",
      "env-local": "{ink-muted}",
      "env-preview": "{ok}",
      "env-production": "{accent}",
    },
  },
  font: {
    sans: "\"Geist\", ui-sans-serif, system-ui, -apple-system, \"Segoe UI\", sans-serif",
    mono: "\"Geist Mono\", ui-monospace, \"SF Mono\", Menlo, Consolas, monospace",
  },
  type: {
    "display": {
      "fontSize": "56px",
      "lineHeight": "60px",
      "fontWeight": 600,
      "letterSpacing": "-0.03em",
      "family": "sans"
    },
    "title": {
      "fontSize": "32px",
      "lineHeight": "40px",
      "fontWeight": 600,
      "letterSpacing": "-0.02em",
      "family": "sans"
    },
    "heading": {
      "fontSize": "22px",
      "lineHeight": "28px",
      "fontWeight": 600,
      "letterSpacing": "-0.01em",
      "family": "sans"
    },
    "subheading": {
      "fontSize": "16px",
      "lineHeight": "24px",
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
      "fontSize": "13px",
      "lineHeight": "20px",
      "fontWeight": 500,
      "family": "sans"
    },
    "metric": {
      "fontSize": "22px",
      "lineHeight": "28px",
      "fontWeight": 600,
      "letterSpacing": "-0.01em",
      "family": "sans"
    },
    "code": {
      "fontSize": "13px",
      "lineHeight": "20px",
      "fontWeight": 400,
      "family": "mono"
    },
    "code-sm": {
      "fontSize": "13px",
      "lineHeight": "20px",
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
    "radius-sm": 2,
    "radius-md": 4,
    "radius-lg": 6,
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
