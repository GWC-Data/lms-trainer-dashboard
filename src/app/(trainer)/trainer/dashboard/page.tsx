"use client";

import React, { useEffect, useMemo, useState } from "react";
import { BookOpen, Layers, Users, Clock, AlertCircle, RefreshCw } from "lucide-react";
import { ApiUnavailableState } from "@/components/common/ApiUnavailableState";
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
import { isBatchActive } from "@/lib/batchStatus";
import { sessionDateToYmd } from "@/lib/utils";
import {
  buildDashboardCoursesFromBatches,
  mapUpcomingSchedule,
} from "@/services/api/trainerDashboardApi";
import type { DashboardInstitution, DashboardSummary } from "@/services/types/trainerDashboard.types";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  ALL_INSTITUTIONS,
  fetchTrainerDashboardThunk,
  setSelectedInstitutionId,
} from "@/store/slices/trainerDashboardSlice";

export default function TrainerDashboardPage() {
  const dispatch = useAppDispatch();
  const { user } = useAppSelector((state) => state.auth);
  const { data, status, error, selectedInstitutionId } = useAppSelector(
    (state) => state.trainerDashboard
  );

  const [greeting, setGreeting] = useState("Good morning");
  const [todayFormatted, setTodayFormatted] = useState("");

  useEffect(() => {
    dispatch(fetchTrainerDashboardThunk(false));
  }, [dispatch]);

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
    user?.firstName || (user?.email ? user.email.split("@")[0] : "Trainer");

  const handleRefresh = async () => {
    dispatch(fetchTrainerDashboardThunk(true));
  };

  // Merge institutions derived from assigned batches with profile metadata (`typeName`, `code`) from the signed-in user.
  const institutions = useMemo<DashboardInstitution[]>(() => {
    const authById = new Map((user?.institutions ?? []).map((i) => [i.id, i]));
    const batchInstitutions = data?.institutions ?? [];
    const seen = new Set<string>();
    const merged: DashboardInstitution[] = [];

    for (const inst of batchInstitutions) {
      seen.add(inst.id);
      const authMeta = authById.get(inst.id);
      merged.push({
        ...inst,
        typeName: authMeta?.typeName ?? inst.typeName ?? null,
        code: authMeta?.code ?? inst.code ?? null,
      });
    }

    for (const authInst of user?.institutions ?? []) {
      if (seen.has(authInst.id)) continue;
      merged.push({
        id: authInst.id,
        name: authInst.name,
        type: authInst.type,
        typeName: authInst.typeName ?? null,
        code: authInst.code ?? null,
        batchesCount: 0,
        coursesCount: 0,
        traineesCount: 0,
      });
    }

    return merged.sort((a, b) => a.name.localeCompare(b.name));
  }, [data?.institutions, user?.institutions]);

  // Keep selected institution valid; single-institution trainers always stay scoped to that institution.
  const effectiveInstitutionId = useMemo(() => {
    if (institutions.length === 1) return institutions[0].id;
    if (
      selectedInstitutionId !== ALL_INSTITUTIONS &&
      institutions.some((i) => i.id === selectedInstitutionId)
    ) {
      return selectedInstitutionId;
    }
    return ALL_INSTITUTIONS;
  }, [institutions, selectedInstitutionId]);

  const isMultiInstitution = institutions.length > 1;
  const isFilteredToOne = isMultiInstitution && effectiveInstitutionId !== ALL_INSTITUTIONS;

  const scopedView = useMemo(() => {
    const baseSummary: DashboardSummary = data?.summary ?? {
      assignedCourses: 0,
      activeBatches: 0,
      totalTrainees: 0,
      upcomingClasses: 0,
      atRiskTrainees: 0,
      pendingEvaluations: 0,
      averageAttendance: 0,
      attendanceRecordedCount: 0,
    };

    const allBatches = data?.batches ?? [];
    const allSessions = data?.recentSessions ?? [];
    const allPending = data?.pendingSubmissions ?? [];
    const today = sessionDateToYmd(new Date().toISOString());

    // Raw sessions are fetched only when the assigned batches span several institutions. Without them,
    // scoping to the one institution that holds every batch is the whole view, unchanged.
    const scopeIsWholeView =
      !data?.recentSessions &&
      allBatches.length > 0 &&
      allBatches.every((b) => b.institutionId === effectiveInstitutionId);

    if (!isFilteredToOne || scopeIsWholeView) {
      return {
        summary: baseSummary,
        courses: data?.courses ?? [],
        upcomingSchedule: (data?.upcomingSchedule ?? []).slice(0, 6),
        courseCount: data?.courses?.length ?? baseSummary.assignedCourses,
        batchCount: allBatches.length,
      };
    }

    const scopedBatches = allBatches.filter((b) => b.institutionId === effectiveInstitutionId);
    const scopedActiveBatches = scopedBatches.filter(isBatchActive).length;
    const scopedBatchIds = new Set(scopedBatches.map((b) => b.id));
    const scopedSessions = allSessions.filter(
      (s) => s.institutionId === effectiveInstitutionId || scopedBatchIds.has(s.batchId)
    );
    const upcomingSessions = scopedSessions.filter(
      (s) => s.sessionDate >= today && !["CLOSED", "CANCELLED"].includes(s.status.toUpperCase())
    );
    const scopedCourses = buildDashboardCoursesFromBatches(scopedBatches, upcomingSessions);
    const scopedSchedule = mapUpcomingSchedule(scopedSessions, today).slice(0, 6);

    const traineeTotal = scopedBatches.reduce((sum, b) => sum + b.traineeCount, 0);

    let presentAndLate = 0;
    let eligibleRecords = 0;
    for (const s of scopedSessions) {
      presentAndLate += s.presentCount + s.lateCount;
      eligibleRecords += Math.max(0, s.markedCount - s.excusedCount);
    }
    const avgPct = eligibleRecords > 0 ? Math.round((1000 * presentAndLate) / eligibleRecords) / 10 : 0;

    const scopedPending =
      allPending.length > 0
        ? allPending.filter(
            (p) =>
              p.institutionId === effectiveInstitutionId ||
              (p.batchId ? scopedBatchIds.has(p.batchId) : false)
          ).length
        : 0;

    return {
      summary: {
        assignedCourses: scopedCourses.length,
        activeBatches: scopedActiveBatches,
        totalTrainees: traineeTotal,
        upcomingClasses: upcomingSessions.length,
        atRiskTrainees: 0,
        pendingEvaluations: scopedPending,
        averageAttendance: avgPct,
        attendanceRecordedCount: eligibleRecords,
        myAttendance: {
          totalSessions: scopedSessions.length,
          present: presentAndLate,
          absent: Math.max(0, eligibleRecords - presentAndLate),
          percentage: eligibleRecords > 0 ? avgPct : null,
        },
      },
      courses: scopedCourses,
      upcomingSchedule: scopedSchedule,
      courseCount: scopedCourses.length,
      batchCount: scopedBatches.length,
    };
  }, [data, effectiveInstitutionId, isFilteredToOne]);

  if (status === "LOADING" && !data) {
    return <PageLoader fullScreen={false} label="Preparing your workspace..." />;
  }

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

  const { summary, courses, upcomingSchedule, courseCount, batchCount } = scopedView;

  const stats = [
    {
      label: "Assigned Courses",
      value: summary.assignedCourses,
      icon: BookOpen,
      iconColor: "text-[#DE896A]",
      iconBg: "border-[#F5D0C5] bg-[#FDF3F0]",
    },
    {
      label: "Active Batches",
      value: summary.activeBatches,
      icon: Layers,
      iconColor: "text-indigo-600",
      iconBg: "border-indigo-200/80 bg-indigo-50/70",
    },
    {
      label: "Total Trainees",
      value: summary.totalTrainees,
      icon: Users,
      iconColor: "text-emerald-600",
      iconBg: "border-emerald-200/80 bg-emerald-50/70",
    },
    {
      label: "Upcoming Classes",
      value: summary.upcomingClasses,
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

      {error && data && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
          <div className="flex min-w-0 items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span className="text-[13px]">{error.message}</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleRefresh}
            className="h-8 gap-1.5 rounded-[6px] text-xs text-red-700 hover:bg-red-100 cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Retry
          </Button>
        </div>
      )}

      <InstitutionCard
        institutions={institutions}
        selectedInstitutionId={effectiveInstitutionId}
        onSelectInstitution={(nextId) => dispatch(setSelectedInstitutionId(nextId))}
        studentCount={summary.totalTrainees}
        courseCount={courseCount}
        batchCount={batchCount}
      />

      <div className="grid w-full min-w-0 grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4 items-stretch">
        {stats.map((s) => (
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
          <CourseCard courses={courses} showInstitutions={isMultiInstitution && !isFilteredToOne} />
        </div>
        <div className="flex min-w-0 flex-col lg:col-span-4">
          <ScheduleCard
            upcomingSchedule={upcomingSchedule}
            showInstitution={isMultiInstitution && !isFilteredToOne}
          />
        </div>
      </div>

      <div className="grid w-full min-w-0 grid-cols-1 gap-4 md:grid-cols-2 min-[1200px]:grid-cols-3 items-stretch">
        <div className="flex min-w-0 flex-col">
          <MyAttendanceCard summary={summary} />
        </div>
        <div className="flex min-w-0 flex-col">
          <LearningOverviewCard />
        </div>
        <div className="flex min-w-0 flex-col md:col-span-2 min-[1200px]:col-span-1">
          <PendingEvaluationsCard count={summary.pendingEvaluations ?? 0} />
        </div>
      </div>
    </div>
  );
}
