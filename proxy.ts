import { NextResponse, type NextRequest } from "next/server";
import { homeFor, isStaff } from "./lib/roles";
import { SESSION_COOKIE, verifySession } from "./lib/session-token";

// Runs before every page request (Next.js 16 "proxy", formerly "middleware").
// First line of defence: logged-out users only ever see /login, and investors
// can't open staff pages. Pages re-check with requireUser() as well.

const PUBLIC_PATHS = ["/login"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const session = await verifySession(
    request.cookies.get(SESSION_COOKIE)?.value,
  );
  const isPublic = PUBLIC_PATHS.includes(pathname);

  // Not logged in → login page.
  if (!session && !isPublic) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (session) {
    // Already logged in → skip the login page.
    if (isPublic) {
      return NextResponse.redirect(new URL(homeFor(session.role), request.url));
    }
    // Staff area is for Knight Frank staff only.
    if (pathname.startsWith("/staff") && !isStaff(session.role)) {
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  // Everything except Next.js internals, API routes and static files.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.[\\w]+$).*)"],
};
