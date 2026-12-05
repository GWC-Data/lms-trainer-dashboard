"use client";

import React, { useEffect, useState } from "react";
import { useAppSelector } from "@/store/hooks";
import { TrainerSidebar } from "@/components/layouts/TrainerSidebar";
import { TrainerTopbar } from "@/components/layouts/TrainerTopbar";
import { TrainerPortalBackground } from "@/components/layouts/TrainerPortalBackground";
import { PageLoader } from "@/components/ui/PageLoader";
import { SessionLoader } from "@/components/ui/SessionLoader";
import { TooltipProvider } from "@/components/ui/tooltip";
import { UnauthorizedState } from "@/components/common/UnauthorizedState";

export default function TrainerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, status, isBootstrapping, isLoggingOut } = useAppSelector((state) => state.auth);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isBootstrapping && !isLoggingOut && status === "UNAUTHENTICATED") {
      window.location.replace("/login");
    }
  }, [status, isBootstrapping, isLoggingOut]);



  if (!mounted || isBootstrapping) {
    return <SessionLoader label="Preparing your workspace..." />;
  }

  if (!user) {
    return isLoggingOut ? null : <PageLoader label="Redirecting to secure login..." />;
  }

  if (!isLoggingOut && status === "UNAUTHENTICATED") {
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
    <TooltipProvider delayDuration={250}>
      <div className="flex h-dvh w-full overflow-hidden bg-white">
        <TrainerSidebar />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-white">
          <TrainerTopbar />
          <main className="relative min-h-0 flex-1 overflow-hidden bg-[#FDF1EE]">
            <TrainerPortalBackground />
            <div className="relative z-10 h-full overflow-y-auto overflow-x-hidden overscroll-contain [&::-webkit-scrollbar]:hidden [&::-webkit-scrollbar]:w-0 [scrollbar-width:none] [-ms-overflow-style:none] px-3 py-3.5 sm:px-4 lg:px-5">
              <div className="mx-auto w-full min-w-0 min-[1920px]:max-w-[1760px]">{children}</div>
            </div>
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}
