"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useAppSelector } from "@/store/hooks";
import { TrainerSidebar } from "@/components/layouts/TrainerSidebar";
import { TrainerTopbar } from "@/components/layouts/TrainerTopbar";
import { TrainerPortalBackground } from "@/components/layouts/TrainerPortalBackground";
import { PageLoader } from "@/components/ui/PageLoader";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ApiErrorToaster } from "@/components/common/ApiErrorToaster";

export default function TrainerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, isLoggingOut } = useAppSelector((state) => state.auth);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!user && !isLoggingOut) {
      window.location.replace("/login");
    }
  }, [user, isLoggingOut]);

  if (!mounted) {
    return <PageLoader label="Preparing your workspace..." />;
  }

  if (!user) {
    return isLoggingOut ? null : <PageLoader label="Redirecting to secure login..." />;
  }

  return (
    <TooltipProvider delayDuration={250}>
      <ApiErrorToaster />
      <div className="flex h-dvh w-full overflow-hidden bg-white">
        <TrainerSidebar />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-white">
          <TrainerTopbar />
          <main className="relative min-h-0 flex-1 overflow-hidden bg-[#FDF1EE]">
            <TrainerPortalBackground />
            <div className="relative z-10 h-full overflow-y-auto overflow-x-hidden overscroll-contain [&::-webkit-scrollbar]:hidden [&::-webkit-scrollbar]:w-0 [scrollbar-width:none] [-ms-overflow-style:none] px-3 py-3.5 sm:px-4 lg:px-5">
              <div className="mx-auto w-full min-w-0 min-[1920px]:max-w-[1760px]">
                <Suspense fallback={<PageLoader fullScreen={false} label="Loading..." />}>{children}</Suspense>
              </div>
            </div>
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}
