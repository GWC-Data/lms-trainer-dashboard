import type { NextRequest } from "next/server";
import {
  API_URL,
  appendExpiredSessionCookies,
  csrfRejected,
  isAppRequest,
  jsonResponse,
  sessionCookieHeader,
  setCookiesOf,
  upstreamHeaders,
} from "@/server/backend";

export async function POST(req: NextRequest): Promise<Response> {
  if (!isAppRequest(req.headers)) return csrfRejected();
  const headers = new Headers();
  const cookie = sessionCookieHeader(req.cookies);
  if (cookie) {
    try {
      const upstream = await fetch(`${API_URL}/auth/logout`, {
        method: "POST",
        headers: upstreamHeaders(req.headers, cookie),
        body: "{}",
        cache: "no-store",
      });
      for (const setCookie of setCookiesOf(upstream)) headers.append("set-cookie", setCookie);
    } catch {
      // Signed out here regardless; the session ends on the server at its idle or absolute deadline.
    }
  }
  appendExpiredSessionCookies(headers);
  return jsonResponse({ success: true }, 200, headers);
}
