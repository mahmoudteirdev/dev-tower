const HERE = "http://dt.invalid";

/** Where to go after signing in: a path inside this app, never another site. Anything else means "/". */
export function safeNext(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("/")) return "/";
  let url: URL;
  try {
    url = new URL(value, HERE);
  } catch {
    return "/";
  }
  // "//evil.com" and "/\evil.com" change the origin; "/.//evil.com" only shows once it's normalised.
  if (url.origin !== HERE || url.pathname.startsWith("//")) return "/";
  if (/^\/(api|sign-in|session-ended)(\/|$)/.test(url.pathname)) return "/";
  return url.pathname + url.search;
}
