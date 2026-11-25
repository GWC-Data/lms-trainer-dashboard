"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Layers, Users, Clock, AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { PageLoader } from "@/components/ui/PageLoader";
import { NetworkErrorState } from "@/components/common/NetworkErrorState";
import { ApiUnavailableState } from "@/components/common/ApiUnavailableState";
import { ServerErrorState } from "@/components/common/ServerErrorState";
import { BlockedDependencyBanner } from "@/components/common/BlockedDependencyBanner";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { fetchTrainerDashboardThunk } from "@/store/slices/trainerDashboardSlice";
import { DashboardTraineeSupport } from "@/services/types/trainerDashboard.types";

import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { StatCard } from "@/components/dashboard/StatCard";
import { CourseCard } from "@/components/dashboard/CourseCard";
import { ScheduleCard } from "@/components/dashboard/ScheduleCard";
import { MyAttendanceCard } from "@/components/dashboard/MyAttendanceCard";
import { LearningOverviewCard } from "@/components/dashboard/LearningOverviewCard";
import { SupportTraineeCard } from "@/components/dashboard/SupportTraineeCard";
import { InstitutionCard } from "@/components/dashboard/InstitutionCard";

export default function TrainerDashboardPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { user } = useAppSelector((state) => state.auth);
  const { data, status, error, isRefreshing } = useAppSelector(
    (state) => state.trainerDashboard
  );

  const [greeting, setGreeting] = useState("Good morning");
  const [todayFormatted, setTodayFormatted] = useState("");

  // Hydration-safe clock calculation
  useEffect(() => {
    const hour = new Date().getHours();
    if (hour < 12) setGreeting("Good morning");
    else if (hour < 18) setGreeting("Good afternoon");
    else setGreeting("Good evening");

    setTodayFormatted(
      new Date().toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    );
  }, []);

  const trainerFirstName =
    user?.firstName ||
    (user?.fullName ? user.fullName.split(" ")[0] : "") ||
    (user?.email ? user.email.split("@")[0] : "Trainer");

  const handleRefresh = async () => {
    dispatch(fetchTrainerDashboardThunk(true));
  };

  const handleTraineeClick = (trainee: DashboardTraineeSupport) => {
    const query = trainee.batchId ? `?batchId=${encodeURIComponent(trainee.batchId)}` : "";
    router.push(`/trainer/trainees${query}`);
  };

  // Full loading state when initial data is not yet available
  if (status === "LOADING" && !data) {
    return <PageLoader label="Loading trainer dashboard metrics..." />;
  }

  // Network connection error
  if (status === "NETWORK_ERROR" && !data) {
    return (
      <div className="py-8">
        <NetworkErrorState
          onRetry={handleRefresh}
          message="The LMS backend service is unreachable. Please verify server status on port 8080."
        />
      </div>
    );
  }

  // Backend route not registered / 404
  if (status === "UNAVAILABLE" && !data) {
    return (
      <div className="py-8">
        <ApiUnavailableState
          endpoint="/dashboard/overview"
          featureName="Trainer Dashboard"
          details="The backend endpoint /dashboard/overview is currently unavailable."
        />
      </div>
    );
  }

  // Server error 5xx
  if (status === "SERVER_ERROR" && !data) {
    return (
      <div className="py-8">
        <ServerErrorState
          onRetry={handleRefresh}
          message={error?.message || "Internal server error retrieving trainer dashboard data."}
        />
      </div>
    );
  }

  const summary = data?.summary || {
    assignedCourses: 0,
    activeBatches: 0,
    totalTrainees: 0,
    upcomingClasses: 0,
    atRiskTrainees: 0,
    pendingEvaluations: 0,
    averageAttendance: 0,
  };

  const courses = data?.courses || [];
  const upcomingSchedule = data?.upcomingSchedule || [];
  const traineesNeedingSupport = data?.traineesNeedingSupport || [];

  const stats = [
    {
      label: "Assigned Courses",
      value: summary.assignedCourses,
      icon: BookOpen,
      chipBg: "bg-[#FBECE7] text-[#DE896A]",
    },
    {
      label: "Active Batches",
      value: summary.activeBatches,
      icon: Layers,
      chipBg: "bg-purple-50 text-purple-600",
    },
    {
      label: "Total Trainees",
      value: summary.totalTrainees,
      icon: Users,
      chipBg: "bg-sky-50 text-sky-600",
    },
    {
      label: "Upcoming Classes",
      value: summary.upcomingClasses,
      icon: Clock,
      chipBg: "bg-emerald-50 text-emerald-600",
    },
  ];

  return (
    <div className="w-full min-w-0 space-y-3.5 sm:space-y-4 max-w-[1536px] mx-auto pb-8">
      {/* ── Top Greeting Hero ────────────────────────────────────────────── */}
      <DashboardHeader
        greeting={greeting}
        trainerFirstName={trainerFirstName}
        todayFormatted={todayFormatted}
        onRefresh={handleRefresh}
        isRefreshing={isRefreshing}
      />

      {/* ── Architectural Contract Guard Banners ──────────────────────────── */}
      <div className="space-y-2.5">
        <BlockedDependencyBanner
          featureName="Multi-Institution Context Scoping"
          reason="The target architecture supports trainers assigned across multiple independent institutions. Context header scoping (X-Institution-Id) is held pending backend contract verification."
          requiredContract="Backend endpoint to list trainer's assigned institutions and confirm multi-tenant session contract."
        />
        <BlockedDependencyBanner
          featureName="Certificate Recommendation Workflow"
          reason="Trainers recommend qualified trainees based on attendance and assessment criteria. This workflow is held pending backend certificate endpoints."
          requiredContract="Backend endpoints for trainer candidate review and recommendation (e.g. POST /api/trainer/certificates/recommend)."
        />
      </div>

      {/* ── Transient Error Banner ────────────────────────────────────────── */}
      {error && data && (
        <div className="flex items-center justify-between rounded-xl sm:rounded-2xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 shadow-xs">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span className="text-xs sm:text-sm">{error.message}</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleRefresh}
            className="flex items-center gap-1.5 text-xs text-red-700 hover:bg-red-100 font-semibold h-7.5 cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            Retry
          </Button>
        </div>
      )}

      {/* ── Row 1: KPI Cards (1 col mobile, 2 col tablet, 4 col desktop) ───── */}
      <InstitutionCard studentCount={summary.totalTrainees} />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5 lg:gap-4 w-full min-w-0">
        {stats.map((s) => (
          <StatCard
            key={s.label}
            label={s.label}
            value={s.value}
            icon={s.icon}
            chipBg={s.chipBg}
          />
        ))}
      </div>

      {/* ── Row 2: Courses & Upcoming Schedule (Balanced Operations) ───────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 lg:gap-4.5 items-stretch w-full min-w-0">
        <div className="lg:col-span-7 xl:col-span-8 min-w-0 flex flex-col">
          <CourseCard courses={courses} className="h-full" />
        </div>
        <div className="lg:col-span-5 xl:col-span-4 min-w-0 flex flex-col">
          <ScheduleCard upcomingSchedule={upcomingSchedule} className="h-full" />
        </div>
      </div>

      {/* ── Row 3: My Attendance, Learning Overview & Trainees Needing Support ─ */}
      <div className="grid grid-cols-1 md:grid-cols-2 min-[1200px]:grid-cols-3 gap-3.5 sm:gap-4 lg:gap-4.5 items-stretch w-full min-w-0">
        <div className="min-w-0 flex flex-col">
          <MyAttendanceCard summary={summary} className="h-full" />
        </div>
        <div className="min-w-0 flex flex-col">
          <LearningOverviewCard className="h-full" />
        </div>
        <div className="min-w-0 flex flex-col md:col-span-2 min-[1200px]:col-span-1">
          <SupportTraineeCard
            traineesNeedingSupport={traineesNeedingSupport}
            onTraineeClick={handleTraineeClick}
            className="h-full"
          />
        </div>
      </div>
    </div>
  );
}
