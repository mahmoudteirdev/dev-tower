export type Theme = "system" | "light" | "dark";

/** The chosen theme lives in this cookie; without it the app follows the system. */
export const THEME_COOKIE = "dt-theme";

/** Runs in <head> before the first paint, so a chosen theme never flashes the other one. Pages stay static. */
export const themeScript = `(()=>{const m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(light|dark)/);if(m)document.documentElement.classList.add("theme-"+m[1])})()`;
