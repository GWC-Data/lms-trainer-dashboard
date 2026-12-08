/**
 * Server-to-server access to the TeqCertify API for this dashboard's Next.js server.
 * Only route handlers, middleware and server components import this — never a client component.
 *
 * The browser talks to this dashboard's own origin only. Sign-in, refresh and sign-out run here and pass the API's
 * `Set-Cookie` headers through, so the httpOnly `accessToken` / `refreshToken` cookies are first-party cookies of the
 * dashboard's domain and no token or user record from those calls ever reaches the browser.
 */
/**
 * The TeqCertify API this dashboard's server forwards to. Resolved from the settings that already exist, so no
 * environment or deploy file has to change:
 *  1. BACKEND_URL, when set;
 *  2. otherwise the origin of NEXT_PUBLIC_API_BASE_URL — the deploy workflow and local .env files name the API there
 *     (e.g. https://…run.app/api/v1 or http://localhost:8080). The browser no longer uses that value: it always
 *     calls /api/v1 on this dashboard;
 *  3. otherwise the production API in production and http://localhost:8080 in development.
 * Keep in step with next.config.mjs. (NEXT_PUBLIC_* values are fixed at build time.)
 */
const resolveBackendUrl = (): string => {
  if (process.env.BACKEND_URL) return process.env.BACKEND_URL;
  const publicApi = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (publicApi && /^https?:\/\//i.test(publicApi)) return new URL(publicApi).origin;
  return process.env.NODE_ENV === "production"
    ? "https://teqcertify-lms-backend-91249685769.asia-south1.run.app"
    : "http://localhost:8080";
};
export const BACKEND_URL = resolveBackendUrl().replace(/\/+$/, "");
export const API_URL = `${BACKEND_URL}/api/v1`;

export const PORTAL = "TRAINER" as const;
export const ACCESS_COOKIE = "accessToken";
export const REFRESH_COOKIE = "refreshToken";

/** Headers for a call to the API. `cookie: null` sends no cookie at all. */
export function upstreamHeaders(incoming: Headers, cookie: string | null): Headers {
  const headers = new Headers({
    accept: "application/json",
    "content-type": "application/json",
    "x-requested-with": "XMLHttpRequest",
  });
  // The API rate-limits and locks out sign-in per client IP (left-most X-Forwarded-For): without this every
  // visitor would share this server's address.
  const forwardedFor = incoming.get("x-forwarded-for") ?? incoming.get("x-real-ip");
  if (forwardedFor) headers.set("x-forwarded-for", forwardedFor);
  const userAgent = incoming.get("user-agent");
  if (userAgent) headers.set("user-agent", userAgent);
  if (cookie) headers.set("cookie", cookie);
  return headers;
}

/** The API's Set-Cookie headers, one string per cookie. */
export const setCookiesOf = (res: Response): string[] => res.headers.getSetCookie();

/** "name=value" pairs from Set-Cookie strings (attributes dropped). */
export function cookiePairs(setCookies: string[]): Array<[string, string]> {
  return setCookies.map((raw) => {
    const pair = raw.split(";", 1)[0];
    const eq = pair.indexOf("=");
    return [pair.slice(0, eq).trim(), pair.slice(eq + 1).trim()];
  });
}

/** Seconds until the JWT's `exp` (unverified: the API verifies). Negative / -1 when missing or unreadable. */
export function secondsUntilExpiry(token: string | undefined): number {
  if (!token) return -1;
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8"));
    return typeof payload.exp === "number" ? payload.exp - Math.floor(Date.now() / 1000) : -1;
  } catch {
    return -1;
  }
}

/**
 * Appends Set-Cookie headers that delete both session cookies.
 *
 * Written as raw headers, never through `NextResponse.cookies`: that API rewrites every `set-cookie` header from its
 * own list, which would drop the upstream cookies appended next to it. Each cookie is expired twice, plain and as
 * `Secure; SameSite=None; Partitioned`, because the API sets partitioned cookies in production and a browser only
 * removes a partitioned cookie with a Set-Cookie that is partitioned too.
 */
export function appendExpiredSessionCookies(headers: Headers): void {
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE]) {
    headers.append("set-cookie", `${name}=; Path=/; Max-Age=0; HttpOnly`);
    headers.append("set-cookie", `${name}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`);
  }
}

/**
 * CSRF guard for this server's POST auth routes. They call the API with `X-Requested-With` themselves, which would
 * otherwise bypass the API's own CSRF rule (login CSRF through a text/plain form post, forced sign-out), so the
 * browser's request must carry the header: this app's clients always send it, and a cross-site form cannot.
 */
export function isAppRequest(incoming: Headers): boolean {
  return Boolean(incoming.get("x-requested-with"));
}

/** The 403 answer for a request that fails `isAppRequest`. */
export const csrfRejected = (): Response => jsonResponse(errorBody("Request rejected", "CSRF_REJECTED"), 403);

/** The API's error envelope, for errors this server answers itself. */
export function errorBody(message: string, code: string) {
  return { success: false, message, error: { code, details: null } };
}

/** A JSON response that no browser or proxy may cache. */
export function jsonResponse(body: unknown, status = 200, headers: Headers = new Headers()): Response {
  headers.set("cache-control", "no-store");
  headers.set("content-type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(body), { status, headers });
}

/** The API's error answer passed on unchanged: status, body and `Retry-After`. */
export function upstreamError(upstream: Response, text: string): Response {
  const headers = new Headers({
    "cache-control": "no-store",
    "content-type": upstream.headers.get("content-type") ?? "application/json; charset=utf-8",
  });
  const retryAfter = upstream.headers.get("retry-after");
  if (retryAfter) headers.set("retry-after", retryAfter);
  return new Response(text, { status: upstream.status, headers });
}

/** A Cookie header holding only the two session cookies of `cookies` (the API reads nothing else), or null. */
export function sessionCookieHeader(cookies: { get(name: string): { value: string } | undefined }): string | null {
  const pairs = [ACCESS_COOKIE, REFRESH_COOKIE].flatMap((name) => {
    const value = cookies.get(name)?.value;
    return value ? [`${name}=${value}`] : [];
  });
  return pairs.length ? pairs.join("; ") : null;
}

export const UPSTREAM_UNAVAILABLE = () =>
  errorBody("The TeqCertify service could not be reached. Please try again.", "UPSTREAM_UNAVAILABLE");

export interface RefreshOutcome { status: number; setCookies: string[]; body: unknown }

/**
 * One API refresh per refresh token at a time in this server instance.
 *
 * A page load and the API calls it triggers can all arrive with the same expired access token. Rotating the refresh
 * token once per request would make the API see a replay and end the session, so concurrent callers share one
 * refresh. The result is kept for a few seconds so requests that arrive just after it (still carrying the old cookie)
 * reuse it too. (The API also has a short grace window for this, across instances.)
 *
 * The map is kept on `globalThis`: the middleware and the route handlers are separate bundles, each with its own copy
 * of this module, and a page load's refresh (middleware) must be shared with the browser's own refresh (route handler).
 */
const shared = globalThis as typeof globalThis & { __teqcertifyRefreshInflight?: Map<string, Promise<RefreshOutcome>> };
const inflight = (shared.__teqcertifyRefreshInflight ??= new Map<string, Promise<RefreshOutcome>>());
export function refreshUpstream(refreshToken: string, incoming: Headers): Promise<RefreshOutcome> {
  const existing = inflight.get(refreshToken);
  if (existing) return existing;
  const pending = (async (): Promise<RefreshOutcome> => {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      headers: upstreamHeaders(incoming, `${REFRESH_COOKIE}=${refreshToken}`),
      body: JSON.stringify({ portal: PORTAL }),
      cache: "no-store",
    });
    return { status: res.status, setCookies: setCookiesOf(res), body: await res.json().catch(() => null) };
  })();
  inflight.set(refreshToken, pending);
  pending
    .catch(() => undefined)
    .finally(() => setTimeout(() => inflight.delete(refreshToken), 5_000));
  return pending;
}
