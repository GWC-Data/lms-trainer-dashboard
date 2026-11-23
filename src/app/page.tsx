"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAppSelector } from "@/store/hooks";
import { PageLoader } from "@/components/ui/PageLoader";

export default function RootPage() {
  const router = useRouter();
  const { user, status, isBootstrapping } = useAppSelector((state) => state.auth);

  useEffect(() => {
    if (!isBootstrapping) {
      if (status === "SUCCESS" && user) {
        if (user.role === "TRAINER" || user.role === "ADMIN" || user.role === "SUPER_ADMIN") {
          router.replace("/trainer/dashboard");
        } else {
          router.replace("/login");
        }
      } else {
        router.replace("/login");
      }
    }
  }, [user, status, isBootstrapping, router]);

  return <PageLoader label="Routing to Trainer workspace..." />;
}
