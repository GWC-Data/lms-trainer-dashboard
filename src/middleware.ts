import { NextResponse, type NextRequest } from "next/server";
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  appendExpiredSessionCookies,
  cookiePairs,
  refreshUpstream,
  secondsUntilExpiry,
  type RefreshOutcome,
} from "@/server/backend";

/**
 * Signed-out visitors never see a trainer page: they are sent to the login page before anything renders.
 *
 * For a page load whose access token is about to expire (or has), the session is refreshed here first, and the fresh
 * cookies are written into this request as well as the response, so the root layout loads the user with them.
 */

/** Pages anyone may open. `/` only redirects (see app/page.tsx). */
const PUBLIC_PATHS = new Set(["/", "/login", "/forgot-password", "/reset-password", "/set-password"]);

const isPublicPath = (pathname: string): boolean => PUBLIC_PATHS.has(pathname.replace(/\/+$/, "") || "/");

/** A full page load — not a client-side (RSC) navigation, a prefetch or a script's request. */
const isDocumentRequest = (req: NextRequest): boolean =>
  req.headers.get("sec-fetch-dest") === "document" ||
  ((req.headers.get("accept") ?? "").includes("text/html") && !req.headers.get("rsc"));

const loginRedirect = (req: NextRequest): NextResponse => {
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  url.searchParams.set("next", `${req.nextUrl.pathname}${req.nextUrl.search}`);
  return NextResponse.redirect(url);
};

/** The request's Cookie header with `fresh` values in place of the old ones; every other cookie is kept verbatim. */
const replaceCookies = (header: string, fresh: Map<string, string>): string => {
  const kept = header
    .split(";")
    .map((part) => part.trim())
    .filter((part) => {
      if (!part) return false;
      const eq = part.indexOf("=");
      return !fresh.has((eq === -1 ? part : part.slice(0, eq)).trim());
    });
  for (const [name, value] of fresh) kept.push(`${name}=${value}`);
  return kept.join("; ");
};

export async function middleware(req: NextRequest) {
  if (isPublicPath(req.nextUrl.pathname)) return NextResponse.next();

  const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value;
  if (!refreshToken) return loginRedirect(req);

  if (!isDocumentRequest(req) || secondsUntilExpiry(req.cookies.get(ACCESS_COOKIE)?.value) > 30) {
    return NextResponse.next();
  }

  let outcome: RefreshOutcome;
  try {
    outcome = await refreshUpstream(refreshToken, req.headers);
  } catch {
    // The API could not be reached: let the page load; the browser client's 401 handling copes later.
    return NextResponse.next();
  }

  if (outcome.status === 200) {
    const fresh = new Map(
      cookiePairs(outcome.setCookies).filter(([name]) => name === ACCESS_COOKIE || name === REFRESH_COOKIE)
    );
    const headers = new Headers(req.headers);
    headers.set("cookie", replaceCookies(req.headers.get("cookie") ?? "", fresh));
    const res = NextResponse.next({ request: { headers } });
    for (const cookie of outcome.setCookies) res.headers.append("set-cookie", cookie);
    return res;
  }

  if (outcome.status === 401) {
    // The session is over: drop the dead cookies on the way to the login page.
    const res = loginRedirect(req);
    appendExpiredSessionCookies(res.headers);
    return res;
  }

  // 403 PORTAL_MISMATCH: another dashboard's session on the same host (localhost only). No session here, but its
  // cookies are left untouched so that dashboard keeps working.
  if (outcome.status === 403) return loginRedirect(req);

  return NextResponse.next();
}

export const config = {
  runtime: "nodejs",
  matcher: [
    "/((?!api/|_next/|__nextjs|assets/|favicon\\.ico|.*\\.(?:png|jpe?g|gif|svg|webp|avif|ico|bmp|css|js|mjs|map|txt|xml|json|webmanifest|woff2?|ttf|otf|eot|pdf|mp4|webm)$).*)",
  ],
};
