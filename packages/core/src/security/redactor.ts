export type ResourceProvider =
  | "neon"
  | "supabase"
  | "postgres"
  | "upstash"
  | "redis"
  | "mysql"
  | "sqlite"
  | "s3"
  | "cloudflare"
  | "vercel"
  | "resend"
  | "uploadthing"
  | "unknown";

export interface RedactedConnectionInfo {
  safeUrl: string;
  host: string | null;
  database: string | null;
  protocol: string | null;
  provider: ResourceProvider;
}

const KNOWN_SECRET_PATTERNS: RegExp[] = [
  /(postgres(?:ql)?:\/\/)([^:@\s]+):([^@\s]+)@/gi,
  /(rediss?:\/\/)([^:@\s]*):([^@\s]+)@/gi,
  /(mysql:\/\/)([^:@\s]+):([^@\s]+)@/gi,
  /(sk_(?:live|test)_[A-Za-z0-9_-]{8,})/g,
  /(rk_(?:live|test)_[A-Za-z0-9_-]{8,})/g,
  /(re_[A-Za-z0-9_-]{12,})/g,
  /(ghp_[A-Za-z0-9]{16,})/g,
  /(AIza[0-9A-Za-z_-]{20,})/g,
  /(Bearer\s+[A-Za-z0-9._-]{12,})/gi,
];

export function detectProviderFromHost(host: string | null, protocol: string | null): ResourceProvider {
  const h = (host ?? "").toLowerCase();
  if (h.includes("neon.tech")) return "neon";
  if (h.includes("supabase.co") || h.includes("supabase.com")) return "supabase";
  if (h.includes("upstash.io")) return "upstash";
  if (h.includes("amazonaws.com") || h.includes("r2.cloudflarestorage.com")) return "s3";
  if (protocol?.startsWith("postgres")) return "postgres";
  if (protocol?.startsWith("redis")) return "redis";
  if (protocol?.startsWith("mysql")) return "mysql";
  if (protocol === "file") return "sqlite";
  return "unknown";
}

/**
 * Extracts safe topology metadata from a connection URL while stripping credentials and query tokens.
 */
export function redactConnectionUrl(rawUrl: string): RedactedConnectionInfo {
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith("file:")) {
    return {
      safeUrl: trimmed,
      host: "local-file",
      database: trimmed.replace(/^file:/, ""),
      protocol: "file",
      provider: "sqlite",
    };
  }

  try {
    const parsed = new URL(trimmed);
    const protocol = parsed.protocol.replace(":", "");
    const host = parsed.hostname || null;
    const database = parsed.pathname && parsed.pathname !== "/" ? parsed.pathname.slice(1) : null;
    const provider = detectProviderFromHost(host, protocol);

    const authPart = parsed.username || parsed.password ? "[REDACTED]@" : "";
    const portPart = parsed.port ? `:${parsed.port}` : "";
    const dbPart = database ? `/${database}` : "";
    const safeUrl = `${protocol}://${authPart}${host ?? "unknown"}${portPart}${dbPart}`;

    return {
      safeUrl,
      host,
      database,
      protocol,
      provider,
    };
  } catch {
    return {
      safeUrl: "[REDACTED_CONNECTION_STRING]",
      host: null,
      database: null,
      protocol: null,
      provider: "unknown",
    };
  }
}

/**
 * Redacts an arbitrary env value so AI copilots and MCP tools see structure without credentials.
 */
export function redactEnvValue(key: string, value: string): string {
  const upperKey = key.toUpperCase();
  if (
    upperKey.includes("DATABASE_URL") ||
    upperKey.includes("DIRECT_URL") ||
    upperKey.includes("REDIS_URL") ||
    upperKey.includes("POSTGRES") ||
    value.includes("://")
  ) {
    if (value.startsWith("http://") || value.startsWith("https://")) {
      try {
        const u = new URL(value);
        // Strip query tokens if any; keep origin/path for public URLs unless it's Upstash REST URL
        return `${u.protocol}//${u.host}${u.pathname === "/" ? "" : u.pathname}`;
      } catch {
        return "[REDACTED_URL]";
      }
    }
    return redactConnectionUrl(value).safeUrl;
  }

  if (
    upperKey.includes("SECRET") ||
    upperKey.includes("TOKEN") ||
    upperKey.includes("PASSWORD") ||
    upperKey.includes("KEY") ||
    upperKey.includes("PRIVATE")
  ) {
    return "[REDACTED]";
  }

  return redactTextForAI(value);
}

/**
 * Strips inline secrets, connection credentials, and known token prefixes from free-form text/logs.
 */
export function redactTextForAI(input: string): string {
  let output = input;
  output = output.replace(KNOWN_SECRET_PATTERNS[0]!, "$1[REDACTED]@");
  output = output.replace(KNOWN_SECRET_PATTERNS[1]!, "$1[REDACTED]@");
  output = output.replace(KNOWN_SECRET_PATTERNS[2]!, "$1[REDACTED]@");
  for (const pattern of KNOWN_SECRET_PATTERNS.slice(3)) {
    output = output.replace(pattern, "[REDACTED]");
  }
  return output;
}

/** A vault value to keep out of AI requests, named by its env key. */
export interface KnownSecret {
  key: string;
  value: string;
}

/** Values shorter than this ("true", "3000") aren't secrets worth hiding and would mangle ordinary text. */
export const MIN_KNOWN_SECRET_LENGTH = 8;

/**
 * Replaces every occurrence of the given vault values with `[REDACTED:KEY]`,
 * longest first so a value that contains another is caught whole.
 * Returns the keys it replaced, once per occurrence.
 */
export function redactKnownValues(input: string, known: KnownSecret[]): { text: string; keys: string[] } {
  let text = input;
  const keys: string[] = [];
  const sorted = known.filter((k) => k.value.length >= MIN_KNOWN_SECRET_LENGTH).sort((a, b) => b.value.length - a.value.length);
  for (const { key, value } of sorted) {
    const parts = text.split(value);
    if (parts.length === 1) continue;
    for (let i = 1; i < parts.length; i++) keys.push(key);
    text = parts.join(`[REDACTED:${key}]`);
  }
  return { text, keys };
}
