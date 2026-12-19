/** Terminal output in the dt-term colours: ok, warn, err, dim. Plain text when piped or NO_COLOR is set. */
const color = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code: number) => (s: string) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);

export const c = {
  ok: paint(32),
  warn: paint(33),
  err: paint(31),
  dim: paint(2),
  bold: paint(1),
  vault: paint(35),
};

export const say = (line = "") => console.log(line);
export const ok = (msg: string, detail?: string) => say(`${c.ok("✓")} ${msg}${detail ? `  ${c.dim(detail)}` : ""}`);
export const warn = (msg: string, detail?: string) => say(`${c.warn("!")} ${msg}${detail ? `  ${c.dim(detail)}` : ""}`);
export const fail = (msg: string, detail?: string) => say(`${c.err("✕")} ${msg}${detail ? `  ${c.dim(detail)}` : ""}`);

/** A failure the user can act on: printed as one line, exit code 1, no stack trace. */
export class CliError extends Error {}
