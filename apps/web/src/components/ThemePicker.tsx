"use client";

import { useSyncExternalStore } from "react";
import { THEME_COOKIE, type Theme } from "@/lib/theme";

const THEMES: { id: Theme; label: string }[] = [
  { id: "system", label: "System" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
];

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

function current(): Theme {
  const { classList } = document.documentElement;
  return classList.contains("theme-light") ? "light" : classList.contains("theme-dark") ? "dark" : "system";
}

function choose(theme: Theme) {
  const { classList } = document.documentElement;
  classList.remove("theme-light", "theme-dark");
  if (theme !== "system") classList.add(`theme-${theme}`);
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; samesite=lax; max-age=${theme === "system" ? 0 : 31536000}`;
  listeners.forEach((fn) => fn());
}

/** System, light or dark, on this device. */
export function ThemePicker() {
  const theme = useSyncExternalStore(subscribe, current, () => "system" as const);
  return (
    <fieldset className="ui-choice">
      <legend>Theme</legend>
      {THEMES.map((t) => (
        <label key={t.id}>
          <input type="radio" name="theme" checked={theme === t.id} onChange={() => choose(t.id)} />
          {t.label}
        </label>
      ))}
    </fieldset>
  );
}
