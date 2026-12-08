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

const PUBLIC_PATHS = new Set(["/", "/login", "/forgot-password", "/reset-password", "/set-password"]);

const isPublicPath = (pathname: string): boolean => PUBLIC_PATHS.has(pathname.replace(/\/+$/, "") || "/");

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
    const res = loginRedirect(req);
    appendExpiredSessionCookies(res.headers);
    return res;
  }

  if (outcome.status === 403) return loginRedirect(req);

  return NextResponse.next();
}

export const config = {
  runtime: "nodejs",
  matcher: [
    "/((?!api/|_next/|__nextjs|assets/|favicon\\.ico|.*\\.(?:png|jpe?g|gif|svg|webp|avif|ico|bmp|css|js|mjs|map|txt|xml|json|webmanifest|woff2?|ttf|otf|eot|pdf|mp4|webm)$).*)",
  ],
};
