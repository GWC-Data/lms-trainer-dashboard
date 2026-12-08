"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAppSelector } from "@/store/hooks";
import { SessionLoader } from "@/components/ui/SessionLoader";

export default function RootPage() {
  const router = useRouter();
  const { user, status, isBootstrapping } = useAppSelector((state) => state.auth);

  useEffect(() => {
    if (!isBootstrapping) {
      if (status === "SUCCESS" && user) {
        if (String(user.role ?? "").toUpperCase() === "TRAINER") {
          router.replace("/trainer/dashboard");
        } else {
          router.replace("/login");
        }
      } else {
        router.replace("/login");
      }
    }
  }, [user, status, isBootstrapping, router]);

  return <SessionLoader label="Getting your workspace ready…" />;
}
