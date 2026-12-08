import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SIGNED_IN_HOME } from "@/lib/postLoginPath";
import { REFRESH_COOKIE } from "@/server/backend";

/**
 * `/` only redirects, on the server: to the dashboard when the browser holds a session cookie, else to sign-in.
 *
 * Decided from the refresh cookie rather than the loaded user: an access token that has just expired is renewed by
 * the middleware on the way into the dashboard, and a session that is really gone is sent to /login from there.
 */
export default async function RootPage() {
  const hasSession = (await cookies()).has(REFRESH_COOKIE);
  redirect(hasSession ? SIGNED_IN_HOME : "/login");
}
