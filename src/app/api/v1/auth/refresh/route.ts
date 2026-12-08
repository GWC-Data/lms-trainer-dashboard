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
