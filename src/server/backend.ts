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

export function upstreamHeaders(incoming: Headers, cookie: string | null): Headers {
  const headers = new Headers({
    accept: "application/json",
    "content-type": "application/json",
    "x-requested-with": "XMLHttpRequest",
  });
  const forwardedFor = incoming.get("x-forwarded-for") ?? incoming.get("x-real-ip");
  if (forwardedFor) headers.set("x-forwarded-for", forwardedFor);
  const userAgent = incoming.get("user-agent");
  if (userAgent) headers.set("user-agent", userAgent);
  if (cookie) headers.set("cookie", cookie);
  return headers;
}

export const setCookiesOf = (res: Response): string[] => res.headers.getSetCookie();

export function cookiePairs(setCookies: string[]): Array<[string, string]> {
  return setCookies.map((raw) => {
    const pair = raw.split(";", 1)[0];
    const eq = pair.indexOf("=");
    return [pair.slice(0, eq).trim(), pair.slice(eq + 1).trim()];
  });
}

export function secondsUntilExpiry(token: string | undefined): number {
  if (!token) return -1;
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8"));
    return typeof payload.exp === "number" ? payload.exp - Math.floor(Date.now() / 1000) : -1;
  } catch {
    return -1;
  }
}

export function appendExpiredSessionCookies(headers: Headers): void {
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE]) {
    headers.append("set-cookie", `${name}=; Path=/; Max-Age=0; HttpOnly`);
    headers.append("set-cookie", `${name}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`);
  }
}

export function isAppRequest(incoming: Headers): boolean {
  return Boolean(incoming.get("x-requested-with"));
}

export const csrfRejected = (): Response => jsonResponse(errorBody("Request rejected", "CSRF_REJECTED"), 403);

export function errorBody(message: string, code: string) {
  return { success: false, message, error: { code, details: null } };
}

export function jsonResponse(body: unknown, status = 200, headers: Headers = new Headers()): Response {
  headers.set("cache-control", "no-store");
  headers.set("content-type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(body), { status, headers });
}

export function upstreamError(upstream: Response, text: string): Response {
  const headers = new Headers({
    "cache-control": "no-store",
    "content-type": upstream.headers.get("content-type") ?? "application/json; charset=utf-8",
  });
  const retryAfter = upstream.headers.get("retry-after");
  if (retryAfter) headers.set("retry-after", retryAfter);
  return new Response(text, { status: upstream.status, headers });
}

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
