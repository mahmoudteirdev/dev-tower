import { devTowerTokens as t } from "@dev-tower/design-tokens";
import { Platform, type TextStyle } from "react-native";

/** The phone uses the dark palette from the shared tokens. */
export const c = t.color.dark;

export const space = {
  1: t.space["space-1"],
  2: t.space["space-2"],
  3: t.space["space-3"],
  4: t.space["space-4"],
  6: t.space["space-6"],
  8: t.space["space-8"],
};

export const radius = { sm: t.radius["radius-sm"], md: t.radius["radius-md"], lg: t.radius["radius-lg"], full: t.radius["radius-full"] };

/** 44pt touch targets; tab items are 48. */
export const touch = t.control["control-touch"];

const mono = Platform.select({ ios: "Menlo", android: "monospace", default: "ui-monospace, Menlo, Consolas, monospace" });

const px = (v: string) => Number.parseFloat(v);

function style(name: keyof typeof t.type): TextStyle {
  const s = t.type[name] as { fontSize: string; lineHeight: string; fontWeight: number; letterSpacing?: string; family: string };
  const size = px(s.fontSize);
  return {
    fontSize: size,
    lineHeight: px(s.lineHeight),
    fontWeight: String(s.fontWeight) as TextStyle["fontWeight"],
    ...(s.letterSpacing ? { letterSpacing: px(s.letterSpacing) * size } : {}),
    ...(s.family === "mono" ? { fontFamily: mono } : {}),
  };
}

export const type = {
  title: style("title"),
  heading: style("heading"),
  subheading: style("subheading"),
  body: style("body"),
  bodySm: style("body-sm"),
  label: style("label"),
  metric: style("metric"),
  code: style("code"),
};

export type Tone = "danger" | "warn" | "ok" | "muted" | "vault";

export const toneColor: Record<Tone, { fg: string; bg: string }> = {
  danger: { fg: c.danger, bg: c["danger-soft"] },
  warn: { fg: c.warn, bg: c["warn-soft"] },
  ok: { fg: c.ok, bg: c["ok-soft"] },
  muted: { fg: c["ink-muted"], bg: c["surface-raised"] },
  vault: { fg: c.vault, bg: c["vault-soft"] },
};

export const asTone = (s: string): Tone => (s in toneColor ? (s as Tone) : "muted");
