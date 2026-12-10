import type { NextRequest } from "next/server";
import {
  ACCESS_COOKIE,
  API_URL,
  UPSTREAM_UNAVAILABLE,
  jsonResponse,
  upstreamError,
  upstreamHeaders,
} from "@/server/backend";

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
