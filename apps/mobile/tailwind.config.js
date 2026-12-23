const { devTowerTokens: t } = require("@dev-tower/design-tokens");
const plugin = require("tailwindcss/plugin");

// The names the redesign is removing (stage R9); new screens can't use them.
const OLD = /beacon|vault|^env-/;
const names = Object.keys(t.color.light).filter((n) => !OLD.test(n));
/** "#0d566e" as "13 86 110", so classes like bg-accent/80 work. */
const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(" ");
const vars = (theme) => Object.fromEntries(names.map((n) => [`--${n}`, channels(t.color[theme][n])]));

const text = (name) => {
  const { fontSize, lineHeight, fontWeight, letterSpacing } = t.type[name];
  // The phone has no em units.
  const spacing = letterSpacing && { letterSpacing: `${parseFloat(letterSpacing) * parseFloat(fontSize)}px` };
  return [fontSize, { lineHeight, fontWeight: String(fontWeight), ...spacing }];
};

// NativeWind sets this while bundling. Its platformSelect() can't hold a list of fonts.
const MONO = { ios: "Menlo", android: "monospace" }[process.env.NATIVEWIND_OS] ?? "ui-monospace, Menlo, Consolas, monospace";

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  // Colours follow the phone through the media query below. "media" here makes NativeWind 4.2.7 throw on the web.
  darkMode: "class",
  theme: {
    extend: {
      colors: Object.fromEntries(names.map((n) => [n, `rgb(var(--${n}) / <alpha-value>)`])),
      // Page titles are 22/28 on a phone, as on the web's phone width.
      fontSize: { title: text("heading"), sub: text("subheading"), body: text("body"), sm: text("body-sm"), label: text("label"), code: text("code") },
      fontFamily: { mono: MONO },
      borderRadius: { sm: t.radius["radius-sm"], md: t.radius["radius-md"], lg: t.radius["radius-lg"] },
    },
  },
  plugins: [
    plugin(({ addBase }) => addBase({ ":root": vars("light"), "@media (prefers-color-scheme: dark)": { ":root": vars("dark") } })),
  ],
};
