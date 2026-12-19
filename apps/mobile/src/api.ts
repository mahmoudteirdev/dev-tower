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

export async function call<T>(api: string, path: string, opts: { token?: string; method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(api.replace(/\/+$/, "") + path, {
      method: opts.method ?? (opts.body === undefined ? "GET" : "POST"),
      headers: {
        ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
        ...(opts.body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
  } catch {
    throw new ApiError("Can't reach Dev Tower. Check your connection.", 0, "OFFLINE");
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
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
