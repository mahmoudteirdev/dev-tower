export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

/** Status 0 / OFFLINE: the request never reached Dev Tower. */
export const isOffline = (e: unknown) => e instanceof ApiError && e.code === "OFFLINE";
/** Dev Tower was too slow to answer. The phone may well be online. */
export const isTimeout = (e: unknown) => e instanceof ApiError && e.code === "TIMEOUT";

export async function call<T>(api: string, path: string, opts: { token?: string; method?: string; body?: unknown; timeoutMs?: number } = {}): Promise<T> {
  let res: Response;
  let data: { error?: string; code?: string };
  const signal = AbortSignal.timeout(opts.timeoutMs ?? 30_000);
  try {
    res = await fetch(api.replace(/\/+$/, "") + path, {
      method: opts.method ?? (opts.body === undefined ? "GET" : "POST"),
      headers: {
        ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
        ...(opts.body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal,
    });
    data = await res.json().catch((err) => {
      if (signal.aborted) throw err;
      return {};
    });
  } catch {
    if (signal.aborted) throw new ApiError("Dev Tower timed out. Try again in a moment.", 0, "TIMEOUT");
    throw new ApiError("Can't reach Dev Tower. Check your connection.", 0, "OFFLINE");
  }
  if (!res.ok) throw new ApiError(data.error ?? `Dev Tower answered ${res.status}.`, res.status, data.code);
  return data as T;
}

/** devtower://pair?code=…&api=… from the QR on the web. */
export function parsePairLink(text: string): { code: string; api: string } | null {
  const m = /^devtower:\/\/\/?pair\?(.+)$/.exec(text.trim());
  if (!m) return null;
  const q = Object.fromEntries(
    m[1]!.split("&").map((part) => {
      const [k, v = ""] = part.split("=");
      return [decodeURIComponent(k!), decodeURIComponent(v.replace(/\+/g, " "))];
    }),
  );
  return q.code && q.api ? { code: q.code, api: q.api } : null;
}
