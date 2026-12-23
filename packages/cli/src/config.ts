import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** Everything dt keeps on this machine lives in ~/.dev-tower (override with DT_HOME). */
export const home = () => process.env.DT_HOME || join(homedir(), ".dev-tower");
const credentialsFile = () => join(home(), "credentials.json");

export interface Credentials {
  api: string;
  token: string;
  user: { name: string; email: string };
  expiresAt: string;
}

export const DEFAULT_API = "https://dev-tower.vercel.app";

/** Where the user ran dt. pnpm scripts run in the package folder but keep the caller's folder in INIT_CWD. */
export const callerDir = () => process.env.INIT_CWD || process.cwd();

export function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch {
    return null;
  }
}

/** Written owner-only (0600 on macOS and Linux; on Windows the profile folder is already private). */
export function writePrivateJson(file: string, data: unknown) {
  mkdirSync(home(), { recursive: true, mode: 0o700 });
  writeFileSync(file, JSON.stringify(data, null, 2), { mode: 0o600 });
  chmodSync(file, 0o600);
}

export const readCredentials = () => readJson<Credentials>(credentialsFile());
export const saveCredentials = (c: Credentials) => writePrivateJson(credentialsFile(), c);
export function clearCredentials() {
  if (existsSync(credentialsFile())) rmSync(credentialsFile());
}

/** --api wins, then DT_API_URL, then the server you signed in to, then dev-tower.vercel.app. */
export function apiUrl(flag?: string) {
  return (flag || process.env.DT_API_URL || readCredentials()?.api || DEFAULT_API).replace(/\/+$/, "");
}
