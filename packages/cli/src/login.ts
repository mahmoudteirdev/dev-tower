import { spawn } from "node:child_process";
import { hostname, platform } from "node:os";
import { setTimeout as sleep } from "node:timers/promises";
import { call, callOk } from "./api";
import { apiUrl, clearCredentials, readCredentials, saveCredentials } from "./config";
import { c, CliError, ok, say, warn } from "./out";

const OS: Record<string, string> = { win32: "Windows", darwin: "macOS", linux: "Linux" };
const deviceName = () => `${hostname()} · ${OS[platform()] ?? platform()}`;

function openBrowser(url: string) {
  const [cmd, args] =
    platform() === "win32" ? ["cmd", ["/c", "start", '""', url]] : platform() === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
  try {
    spawn(cmd, args as string[], { stdio: "ignore", detached: true, windowsVerbatimArguments: platform() === "win32" }).unref();
  } catch {
    // The URL is printed anyway.
  }
}

interface Started {
  deviceCode: string;
  userCode: string;
  verificationUriComplete: string;
  expiresIn: number;
  interval: number;
}

/** `dt login`: device-code sign-in. The terminal shows a code, you approve it on the web with Passkey or 2FA. */
export async function login(opts: { api?: string; browser: boolean }) {
  const api = apiUrl(opts.api);
  const previous = readCredentials();
  const start = await callOk<Started>("/api/cli/login", { auth: false, api, body: { device: deviceName() } });

  say(`Open this page and check the code matches your terminal:`);
  say(`  ${c.bold(start.verificationUriComplete)}`);
  say();
  say(`  Code  ${c.vault(c.bold(start.userCode))}   ${c.dim(`expires in ${Math.round(start.expiresIn / 60)} min`)}`);
  say();
  if (opts.browser && process.stdout.isTTY) openBrowser(start.verificationUriComplete);
  say(c.dim("Waiting for approval… (Ctrl+C to cancel)"));

  const deadline = Date.now() + start.expiresIn * 1000;
  while (Date.now() < deadline) {
    await sleep(start.interval * 1000);
    const res = await call<{ status?: string; token?: string; expiresAt?: string; user?: { name: string; email: string } }>("/api/cli/login/token", {
      auth: false,
      api,
      body: { deviceCode: start.deviceCode },
    });
    if (res.ok && res.data.status === "pending") continue;
    if (!res.ok) throw new CliError(res.data.message ?? res.data.error ?? `Dev Tower answered ${res.status}.`);
    saveCredentials({ api, token: res.data.token!, user: res.data.user!, expiresAt: res.data.expiresAt! });
    // Signing in again replaces the old token: revoke it so it can't linger.
    if (previous && previous.api === api) {
      await fetch(`${api}/api/cli/me`, { method: "DELETE", headers: { authorization: `Bearer ${previous.token}` }, signal: AbortSignal.timeout(30_000) }).catch(() => undefined);
    }
    ok(`Signed in as ${res.data.user!.name} <${res.data.user!.email}>`, `token expires ${res.data.expiresAt!.slice(0, 10)}`);
    return;
  }
  throw new CliError("The code expired before it was approved. Run dt login again.");
}

/** `dt logout`: revokes this CLI's token on the server, then forgets it here. */
export async function logout() {
  const creds = readCredentials();
  if (!creds) return say("You're not signed in.");
  const res = await call("/api/cli/me", { method: "DELETE" }).catch(() => null);
  clearCredentials();
  if (res?.ok) ok("Signed out", "token revoked on the server");
  else warn("Signed out here", "the server couldn't be reached; the token stops when it expires or is revoked on the web");
}

/** `dt whoami`: the account, this token's expiry, and the workspaces `dt scan --workspace` can use. */
export async function whoami() {
  const me = await callOk<{
    user: { name: string; email: string };
    token: { label: string; expiresAt: string | null };
    workspaces: { id: string; name: string; role: string }[];
  }>("/api/cli/me");
  say(`${c.bold(me.user.name)} <${me.user.email}>  ${c.dim(apiUrl())}`);
  say(c.dim(`This device: ${me.token.label} · token expires ${me.token.expiresAt?.slice(0, 10) ?? "never"}`));
  say();
  for (const w of me.workspaces) say(`  ${w.name}  ${c.dim(w.role)}`);
}
