"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { TrainerSidebar } from "@/components/layouts/TrainerSidebar";
import { TrainerTopbar } from "@/components/layouts/TrainerTopbar";
import { PageLoader } from "@/components/ui/PageLoader";
import { UnauthorizedState } from "@/components/common/UnauthorizedState";
import { fetchTrainerDashboardThunk } from "@/store/slices/trainerDashboardSlice";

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

  // Fetch trainer dashboard metrics once on layout mount for authenticated trainer
  useEffect(() => {
    if (status === "SUCCESS" && user) {
      dispatch(fetchTrainerDashboardThunk(false));
    }
  }, [status, user, dispatch]);

  // Listen for schedule/calendar changes to automatically invalidate and refetch dashboard data
  useEffect(() => {
    const handleScheduleUpdate = () => {
      dispatch(fetchTrainerDashboardThunk(true));
    };

    window.addEventListener("lms:schedule-updated", handleScheduleUpdate);
    return () => {
      window.removeEventListener("lms:schedule-updated", handleScheduleUpdate);
    };
  }, [dispatch]);

  if (!mounted || isBootstrapping) {
    return <PageLoader label="Verifying trainer credentials..." />;
  }

  if (status === "UNAUTHENTICATED" || !user) {
    return <PageLoader label="Redirecting to secure login..." />;
  }

  // Role authorization check
  const isAuthorized =
    user.role === "TRAINER" || user.role === "ADMIN" || user.role === "SUPER_ADMIN";
  if (!isAuthorized) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6 bg-background">
        <UnauthorizedState
          requiredRole="TRAINER"
          message="Your account is not assigned a Trainer role. Please log in with a designated Trainer account."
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
