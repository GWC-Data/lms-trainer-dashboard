"use client";

import { usePathname } from "next/navigation";
import { Toaster } from "sonner";

const AUTH_PATHS = ["/login", "/forgot-password", "/reset-password", "/set-password"];

export function AppToaster() {
  const pathname = usePathname() ?? "";
  const onAuthPage = AUTH_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  return <Toaster position={onAuthPage ? "top-center" : "top-right"} richColors closeButton />;
}
