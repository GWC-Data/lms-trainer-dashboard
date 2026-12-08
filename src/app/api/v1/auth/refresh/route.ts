import type { NextRequest } from "next/server";
import {
  REFRESH_COOKIE,
  UPSTREAM_UNAVAILABLE,
  appendExpiredSessionCookies,
  csrfRejected,
  errorBody,
  isAppRequest,
  jsonResponse,
  refreshUpstream,
  type RefreshOutcome,
} from "@/server/backend";

/**
 * POST /api/v1/auth/refresh — renews the session from the refresh cookie, run on this server.
 *
 * The rotated cookies are passed through; the body says only that it worked. Concurrent refreshes of one token
 * (several 401s, or a page load the middleware is already refreshing) share a single API call.
 *
 *  - 401: the session is gone — both cookies are deleted.
 *  - 403 PORTAL_MISMATCH: the cookie belongs to another dashboard on the same host (localhost only). This tab has no
 *    session, but the cookies are left alone so that dashboard keeps working.
 */
export async function POST(req: NextRequest): Promise<Response> {
  if (!isAppRequest(req.headers)) return csrfRejected();
  const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value;
  if (!refreshToken) {
    return jsonResponse(errorBody("Your session has expired. Please sign in again.", "INVALID_REFRESH_TOKEN"), 401);
  }

  let outcome: RefreshOutcome;
  try {
    outcome = await refreshUpstream(refreshToken, req.headers);
  } catch {
    return jsonResponse(UPSTREAM_UNAVAILABLE(), 502);
  }

  const headers = new Headers();
  for (const cookie of outcome.setCookies) headers.append("set-cookie", cookie);
  if (outcome.status === 200) return jsonResponse({ success: true, data: {} }, 200, headers);

  if (outcome.status === 401) appendExpiredSessionCookies(headers);
  return jsonResponse(
    outcome.body ?? errorBody("Your session could not be renewed. Please sign in again.", "REFRESH_FAILED"),
    outcome.status,
    headers
  );
}
