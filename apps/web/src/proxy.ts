import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic check only: no session cookie means sign in. The real gate (AAL2,
 * from the database) runs in the (app) layout and in every API route.
 */
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    // Visitors who aren't signed in see the landing page at "/".
    if (request.nextUrl.pathname === "/") return NextResponse.rewrite(new URL("/product", request.url));
    return NextResponse.redirect(new URL("/sign-in", request.url));
  }
  return NextResponse.next();
}

export const config = {
  // invite, cli: these pages say what the link is for before sign-in, and check the session themselves.
  // recover: getting back in without a Passkey, so it can't need a session.
  // product, pricing, security, docs, status, privacy: the public site (whole path segments only).
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|sign-in|kit|invite|cli/|(?:recover|product|pricing|security|docs|status|privacy)(?:/|$)).*)",
  ],
};
