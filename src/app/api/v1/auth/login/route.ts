import type { NextRequest } from "next/server";
import { postLoginPath } from "@/lib/postLoginPath";
import {
  API_URL,
  PORTAL,
  UPSTREAM_UNAVAILABLE,
  csrfRejected,
  isAppRequest,
  jsonResponse,
  setCookiesOf,
  upstreamError,
  upstreamHeaders,
} from "@/server/backend";

interface LoginInput {
  email?: unknown;
  password?: unknown;
  deviceId?: unknown;
  signOutOthers?: unknown;
  /** The page the visitor was sent to sign-in from; only a trainer path is honoured. */
  next?: unknown;
}

/**
 * POST /api/v1/auth/login — sign-in, run on this server.
 *
 * The API sets the session cookies on its response; they are passed through, so they become this dashboard's own
 * first-party cookies. The browser receives only where to go next — never the user, never a token. `portal` is set
 * here, so an account that is not a Trainer is refused by the API (403 PORTAL_ROLE_MISMATCH) before a session exists.
 */
export async function POST(req: NextRequest): Promise<Response> {
  if (!isAppRequest(req.headers)) return csrfRejected();
  const input = ((await req.json().catch(() => null)) ?? {}) as LoginInput;

  let upstream: Response;
  try {
    upstream = await fetch(`${API_URL}/auth/login`, {
      method: "POST",
      headers: upstreamHeaders(req.headers, null),
      body: JSON.stringify({
        email: input.email,
        password: input.password,
        deviceId: input.deviceId,
        signOutOthers: input.signOutOthers,
        portal: PORTAL,
      }),
      cache: "no-store",
    });
  } catch {
    return jsonResponse(UPSTREAM_UNAVAILABLE(), 502);
  }

  const text = await upstream.text();
  if (!upstream.ok) return upstreamError(upstream, text);

  let payload: { message?: string; data?: { mustChangePassword?: boolean } } | null = null;
  try {
    payload = JSON.parse(text);
  } catch {
    payload = null;
  }

  const headers = new Headers();
  for (const cookie of setCookiesOf(upstream)) headers.append("set-cookie", cookie);
  return jsonResponse(
    {
      success: true,
      message: payload?.message ?? "Signed in successfully",
      data: {
        redirectTo: postLoginPath(input.next),
        ...(payload?.data?.mustChangePassword ? { mustChangePassword: true } : {}),
      },
    },
    200,
    headers
  );
}
