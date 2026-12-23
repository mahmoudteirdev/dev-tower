import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * "This browser was signed in": no secret, just a flag. An expired session's cookie is
 * gone, so without it someone whose session ended looks like a first-time visitor.
 */
const SEEN = "dt-seen";

/**
 * Optimistic check only: no session cookie means sign in. The real gate (AAL2,
 * from the database) runs in the (app) layout and in every API route.
 */
export function proxy(request: NextRequest) {
  const here = request.nextUrl.clone();
  here.searchParams.delete("_rsc");
  const path = here.pathname + here.search;
  if (!getSessionCookie(request)) {
    if (request.cookies.has(SEEN)) {
      const ended = new URL("/session-ended", request.url);
      if (path !== "/") ended.searchParams.set("next", path);
      const res = NextResponse.redirect(ended);
      // Say it once, when the page itself opens: background prefetches aren't the person seeing it.
      if (request.headers.get("sec-fetch-dest") === "document") res.cookies.delete(SEEN);
      return res;
    }
    // Visitors who aren't signed in see the landing page at "/".
    if (request.nextUrl.pathname === "/") return NextResponse.rewrite(new URL("/product", request.url));
    return NextResponse.redirect(new URL("/sign-in", request.url));
  }
  // Pages behind the gate need their own address, to come back to after signing in.
  const headers = new Headers(request.headers);
  headers.set("x-dt-path", path);
  const res = NextResponse.next({ request: { headers } });
  if (!request.cookies.has(SEEN)) {
    res.cookies.set(SEEN, "1", { httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:", path: "/", maxAge: 60 * 60 * 24 * 90 });
  }
  return res;
}

export const config = {
  // invite, cli: these pages say what the link is for before sign-in, and check the session themselves.
  // recover, session-ended: for people without a session.
  // product, pricing, security, docs, status, privacy: the public site (whole path segments only).
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|sign-in|kit|invite|cli/|(?:recover|session-ended|product|pricing|security|docs|status|privacy)(?:/|$)).*)",
  ],
};
