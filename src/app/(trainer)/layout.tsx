"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { TrainerSidebar } from "@/components/layouts/TrainerSidebar";
import { TrainerTopbar } from "@/components/layouts/TrainerTopbar";
import { PageLoader } from "@/components/ui/PageLoader";
import { UnauthorizedState } from "@/components/common/UnauthorizedState";

export default function TrainerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { user, status, isBootstrapping } = useAppSelector((state) => state.auth);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isBootstrapping && status === "UNAUTHENTICATED") {
      router.replace("/login");
    }
  }, [status, isBootstrapping, router]);



  if (!mounted || isBootstrapping) {
    return <PageLoader label="Verifying trainer credentials..." />;
  }

  if (status === "UNAUTHENTICATED" || !user) {
    return <PageLoader label="Redirecting to secure login..." />;
  }

  /*
   * Trainer accounts only — administrators included.
   *
   * This used to admit ADMIN and SUPER_ADMIN, which is how administrator
   * credentials came to sign in here at all. Admitting them was never
   * harmless: a Super Admin holds every permission in the system, so once a
   * session existed the trainer screens were fully operable by someone whose
   * actions belong in the admin dashboard's audit trail, not a trainer's.
   *
   * The real stop is on the server — sign-in sends `portal: "TRAINER"` and an
   * account that does not belong here is refused before a session exists. This
   * check is the last line for a session that predates that, and it should
   * now be unreachable.
   */
  if (user.role !== "TRAINER") {
    return (
      <div className="flex min-h-screen items-center justify-center p-6 bg-background">
        <UnauthorizedState
          requiredRole="TRAINER"
          message="This is the Trainer dashboard. Your account is not a Trainer account — please sign in on the dashboard for your role."
        />
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#FFF8F6]">
      <TrainerSidebar />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TrainerTopbar />
        <main className="relative flex-1 overflow-hidden">
          <div className="h-full overflow-y-auto overflow-x-hidden px-3 sm:px-4.5 lg:px-6 py-3 sm:py-4">
            <div className="mx-auto max-w-[1536px] min-w-0">{children}</div>
          </div>
        </main>
      </div>
    </div>
  );
}
