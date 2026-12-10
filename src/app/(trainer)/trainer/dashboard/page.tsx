"use client";

import React, { useEffect, useState } from "react";
import { BookOpen, Layers, Users, Clock, AlertCircle, RefreshCw } from "lucide-react";
import { NetworkErrorState } from "@/components/common/NetworkErrorState";
import { ServerErrorState } from "@/components/common/ServerErrorState";
import { CourseCard } from "@/components/dashboard/CourseCard";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { InstitutionCard } from "@/components/dashboard/InstitutionCard";
import { LearningOverviewCard } from "@/components/dashboard/LearningOverviewCard";
import { MyAttendanceCard } from "@/components/dashboard/MyAttendanceCard";
import { PendingEvaluationsCard } from "@/components/dashboard/PendingEvaluationsCard";
import { ScheduleCard } from "@/components/dashboard/ScheduleCard";
import { StatCard } from "@/components/dashboard/StatCard";
import { Button } from "@/components/ui/Button";
import { PageLoader } from "@/components/ui/PageLoader";
import { usePageQuery } from "@/hooks/usePageQuery";
import {
  ALL_INSTITUTIONS,
  DASHBOARD_PAGE,
  type DashboardData,
  type DashboardOptions,
} from "@/services/pages/dashboard";
import { useAppSelector } from "@/store/hooks";

const EMPTY: DashboardData = {
  stats: {
    assignedCourses: 0,
    activeBatches: 0,
    batches: 0,
    totalTrainees: 0,
    upcomingClasses: 0,
    pendingEvaluations: 0,
  },
  attendance: { sessions: 0, recorded: 0, percentage: null },
  courses: [],
  schedule: [],
};

export default function TrainerDashboardPage() {
  const user = useAppSelector((state) => state.auth.user);
  const query = usePageQuery<never, never, DashboardOptions>(DASHBOARD_PAGE, {
    filterKeys: ["institutionId"],
    paged: false,
  });
  const { setFilter } = query;

  const [greeting, setGreeting] = useState("Good morning");
  const [todayFormatted, setTodayFormatted] = useState("");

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

  const institutions = query.options?.institutions ?? [];
  const picked = query.filters.institutionId ?? "";
  const pickIsKnown = institutions.some((institution) => institution.id === picked);
  const optionsLoaded = query.options !== null;

  useEffect(() => {
    if (optionsLoaded && picked && !pickIsKnown) setFilter("institutionId", "");
  }, [optionsLoaded, picked, pickIsKnown, setFilter]);

  const trainerFirstName =
    user?.firstName || (user?.email ? user.email.split("@")[0] : "Trainer");

  const data = query.data as DashboardData | null;

  if (!data && query.loading) {
    return <PageLoader fullScreen={false} label="Preparing your workspace..." />;
  }

  if (!data && query.error) {
    return (
      <div className="py-8">
        {query.errorStatus === null ? (
          <NetworkErrorState
            onRetry={() => query.reload()}
            message="The LMS backend service is unreachable. Please verify server status on port 8080."
          />
        ) : (
          <ServerErrorState onRetry={() => query.reload()} message={query.error} />
        )}
      </div>
    );
  }

  const { stats, attendance, courses, schedule } = data ?? EMPTY;
  const isMultiInstitution = institutions.length > 1;
  const selectedInstitutionId =
    institutions.length === 1
      ? institutions[0].id
      : isMultiInstitution && pickIsKnown
        ? picked
        : ALL_INSTITUTIONS;
  const showInstitutions = isMultiInstitution && selectedInstitutionId === ALL_INSTITUTIONS;

  const statCards = [
    {
      label: "Assigned Courses",
      value: stats.assignedCourses,
      icon: BookOpen,
      iconColor: "text-[#DE896A]",
      iconBg: "border-[#F5D0C5] bg-[#FDF3F0]",
    },
    {
      label: "Active Batches",
      value: stats.activeBatches,
      icon: Layers,
      iconColor: "text-indigo-600",
      iconBg: "border-indigo-200/80 bg-indigo-50/70",
    },
    {
      label: "Total Trainees",
      value: stats.totalTrainees,
      icon: Users,
      iconColor: "text-emerald-600",
      iconBg: "border-emerald-200/80 bg-emerald-50/70",
    },
    {
      label: "Upcoming Classes",
      value: stats.upcomingClasses,
      icon: Clock,
      iconColor: "text-amber-600",
      iconBg: "border-amber-200/80 bg-amber-50/70",
    },
  ];

  return (
    <div className="flex w-full min-w-0 flex-col gap-4 pb-4">
      <DashboardHeader
        greeting={greeting}
        trainerFirstName={trainerFirstName}
        todayFormatted={todayFormatted}
      />

      {query.error && data && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
          <div className="flex min-w-0 items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span className="text-[13px]">{query.error}</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => query.reload()}
            className="h-8 gap-1.5 rounded-[6px] text-xs text-red-700 hover:bg-red-100 cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Retry
          </Button>
        </div>
      )}

      <InstitutionCard
        institutions={institutions}
        selectedInstitutionId={selectedInstitutionId}
        onSelectInstitution={(nextId) => setFilter("institutionId", nextId === ALL_INSTITUTIONS ? "" : nextId)}
        studentCount={stats.totalTrainees}
        courseCount={courses.length}
        batchCount={stats.batches}
      />

      <div className="grid w-full min-w-0 grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4 items-stretch">
        {statCards.map((s) => (
          <StatCard
            key={s.label}
            label={s.label}
            value={s.value}
            icon={s.icon}
            iconColor={s.iconColor}
            iconBg={s.iconBg}
          />
        ))}
      </div>

      <div className="grid w-full min-w-0 grid-cols-1 gap-4 lg:grid-cols-12 items-stretch">
        <div className="flex min-w-0 flex-col lg:col-span-8">
          <CourseCard courses={courses} showInstitutions={showInstitutions} />
        </div>
        <div className="flex min-w-0 flex-col lg:col-span-4">
          <ScheduleCard upcomingSchedule={schedule} showInstitution={showInstitutions} />
        </div>
      </div>

      <div className="grid w-full min-w-0 grid-cols-1 gap-4 md:grid-cols-2 min-[1200px]:grid-cols-3 items-stretch">
        <div className="flex min-w-0 flex-col">
          <MyAttendanceCard attendance={attendance} />
        </div>
        <div className="flex min-w-0 flex-col">
          <LearningOverviewCard />
        </div>
        <div className="flex min-w-0 flex-col md:col-span-2 min-[1200px]:col-span-1">
          <PendingEvaluationsCard count={stats.pendingEvaluations} />
        </div>
      </div>
    </div>
  );
}
