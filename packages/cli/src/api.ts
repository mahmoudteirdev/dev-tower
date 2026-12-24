import { apiUrl, readCredentials } from "./config";
import { CliError } from "./out";

type Json = Record<string, unknown>;

/** One call to the Dev Tower API. With auth, uses the token from `dt login`. */
export async function call<T = Json>(path: string, opts: { method?: string; body?: unknown; auth?: boolean; api?: string; timeoutMs?: number } = {}) {
  const headers: Record<string, string> = { "content-type": "application/json", "user-agent": "dt-cli/0.1.0" };
  if (opts.auth !== false) {
    const creds = readCredentials();
    if (!creds) throw new CliError("You're not signed in. Run dt login first.");
    headers.authorization = `Bearer ${creds.token}`;
  }
  const base = apiUrl(opts.api);
  const timeoutMs = opts.timeoutMs ?? 30_000;
  const signal = AbortSignal.timeout(timeoutMs);
  let res: Response;
  let json: T & { error?: string; message?: string; code?: string };
  try {
    res = await fetch(`${base}${path}`, {
      method: opts.method ?? (opts.body === undefined ? "GET" : "POST"),
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal,
    });
    json = (await res.json().catch((err) => {
      if (signal.aborted) throw err;
      return {};
    })) as typeof json;
  } catch (err) {
    if (signal.aborted) throw new CliError(`Dev Tower at ${base} timed out: no answer in ${timeoutMs / 1000} seconds.`);
    throw new CliError(`Couldn't reach Dev Tower at ${base}: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (res.status === 401 && opts.auth !== false) throw new CliError("Your CLI sign-in expired or was revoked. Run dt login again.");
  return { ok: res.ok, status: res.status, data: json };
}

/** Like call(), but any error status becomes a CliError with the server's sentence. */
export async function callOk<T = Json>(path: string, opts: Parameters<typeof call>[1] = {}) {
  const res = await call<T>(path, opts);
  if (!res.ok) throw new CliError(res.data.message ?? res.data.error ?? `Dev Tower answered ${res.status}.`);
  return res.data;
}
