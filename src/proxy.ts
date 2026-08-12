import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

/**
 * Gate every page behind a session.
 *
 * This only checks that the cookie is a validly signed, unexpired token — it
 * does not hit the database. Pages and server actions still call
 * requireSession() themselves; this is the redirect, not the authority.
 *
 * (Next 16 renamed the `middleware` convention to `proxy`; same runtime, same
 * edge constraints — which is why token verification lives in lib/session.ts.)
 */

const PUBLIC_PATHS = ["/login", "/setup"];

export default async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? await verifySession(token) : null;
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (session && isPublic) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  if (!session && !isPublic) {
    const login = new URL("/login", request.url);
    // Preserve where they were headed so login can bounce them back.
    if (pathname !== "/") login.searchParams.set("next", pathname + search);
    const response = NextResponse.redirect(login);
    if (token) response.cookies.delete(SESSION_COOKIE);
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Everything except Next internals, the PDF route (which authenticates
     * itself and streams a file), and static assets.
     */
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|robots.txt|sitemap.xml).*)",
  ],
};
