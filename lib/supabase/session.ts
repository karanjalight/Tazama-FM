import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { DEMO_AUTH, DEMO_COOKIE } from "@/lib/demo/demo-session";

/** Paths that should bounce a *signed-in* user away to the dashboard. */
const AUTH_ONLY_PATHS = ["/login", "/signup"];

/** Paths that require a signed-in user. */
const PROTECTED_PREFIXES = ["/dashboard", "/onboarding", "/business"];

// "null" was once remembered by mistake, for anyone who opened sign-up without a room.
const LIVE_ROOM = /^\/dashboard\/live\/(?!null$)[a-z0-9-]+$/;
const HEADED = "tz_headed";

/**
 * Refreshes the Supabase auth session on every request and enforces coarse
 * route protection. Fine-grained checks (e.g. "is onboarding complete?") live
 * in the relevant Server Components, which already read the profile.
 *
 * Called from the root `proxy.ts` (Next.js 16's renamed middleware).
 */
export async function updateSession(request: NextRequest) {
  // The kiosk player (`/player/*`) and the device-pairing screen (`/pair`)
  // are public and unauthenticated — skip the Supabase round-trip so a
  // freshly-booted TV box loads instantly. `/pair` deliberately lives
  // outside `/business/*` (not just `/business/pair`) so it never inherits
  // `app/business/layout.tsx`'s own independent auth redirect — that layout
  // wraps every route nested under `/business`, so a route living there is
  // never actually reachable by an unauthenticated kiosk regardless of what
  // this middleware itself decides.
  if (
    request.nextUrl.pathname.startsWith("/player") ||
    request.nextUrl.pathname === "/pair"
  ) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // IMPORTANT: getUser() must run so the session cookie is refreshed.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some((p) => pathname.startsWith(p));
  const isAuthOnly = AUTH_ONLY_PATHS.includes(pathname);

  // A simulated demo session counts as authenticated for route protection.
  const hasDemo = DEMO_AUTH && !!request.cookies.get(DEMO_COOKIE)?.value;
  const authed = !!user || hasDemo;

  if (!authed && isProtected) {
    const redirect = redirectKeepingCookies(request, response, "/login");
    // Someone following a link to a live room should end up in it once they've signed in.
    if (LIVE_ROOM.test(pathname)) redirect.cookies.set(HEADED, pathname, { maxAge: 1800, sameSite: "lax", httpOnly: true, path: "/" });
    return redirect;
  }

  // From a shared room link, straight to making an account.
  const room = `/dashboard/live/${request.nextUrl.searchParams.get("room") ?? ""}`;
  if (!authed && pathname === "/signup" && LIVE_ROOM.test(room)) response.cookies.set(HEADED, room, { maxAge: 1800, sameSite: "lax", httpOnly: true, path: "/" });

  // Signing in, by password or Google, and signing up all end here.
  const headed = request.cookies.get(HEADED)?.value;
  if (authed && pathname === "/dashboard" && headed) {
    const redirect = redirectKeepingCookies(request, response, LIVE_ROOM.test(headed) ? headed : "/dashboard");
    redirect.cookies.delete(HEADED);
    return redirect;
  }

  if (authed && isAuthOnly) {
    return redirectKeepingCookies(request, response, "/dashboard");
  }

  return response;
}

/** Redirect while carrying over any refreshed auth cookies. */
function redirectKeepingCookies(
  request: NextRequest,
  response: NextResponse,
  to: string,
) {
  const url = request.nextUrl.clone();
  url.pathname = to;
  url.search = "";
  const redirect = NextResponse.redirect(url);
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}
