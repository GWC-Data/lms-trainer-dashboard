import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SIGNED_IN_HOME } from "@/lib/postLoginPath";
import { REFRESH_COOKIE } from "@/server/backend";

export default async function RootPage() {
  const hasSession = (await cookies()).has(REFRESH_COOKIE);
  redirect(hasSession ? SIGNED_IN_HOME : "/login");
}
