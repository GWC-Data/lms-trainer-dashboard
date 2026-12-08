import type { NextRequest } from "next/server";
import {
  ACCESS_COOKIE,
  API_URL,
  UPSTREAM_UNAVAILABLE,
  jsonResponse,
  upstreamError,
  upstreamHeaders,
} from "@/server/backend";

/**
 * GET /api/v1/auth/me — the session's state only (`{ session }`: last activity, deadline, idle window).
 *
 * The user record stays on the server: the root layout loads it per request and hands it to the store. A 401 passes
 * through, so the browser client's refresh-and-retry applies here as everywhere else.
 */
export async function GET(req: NextRequest): Promise<Response> {
  const access = req.cookies.get(ACCESS_COOKIE)?.value;
  let upstream: Response;
  try {
    upstream = await fetch(`${API_URL}/auth/me`, {
      headers: upstreamHeaders(req.headers, access ? `${ACCESS_COOKIE}=${access}` : null),
      cache: "no-store",
    });
  } catch {
    return jsonResponse(UPSTREAM_UNAVAILABLE(), 502);
  }

  const text = await upstream.text();
  if (!upstream.ok) return upstreamError(upstream, text);

  let session: unknown = null;
  try {
    session = (JSON.parse(text) as { data?: { session?: unknown } })?.data?.session ?? null;
  } catch {
    session = null;
  }
  return jsonResponse({ success: true, data: { session } });
}
