"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  TrendingUp,
  Users,
  Award,
  CalendarCheck,
  AlertTriangle,
  Download,
  Search,
  BookOpen,
  CheckCircle2,
  X,
  RefreshCw,
  BarChart3,
  Layers,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Avatar, getInitials } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ProgressBar } from "@/components/ui/ProgressBar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
import { Pagination } from "@/components/ui/Pagination";
import { getTrainerFiltersApi } from "@/services/api/trainerCoursesApi";
import { getTrainerTraineesApi } from "@/services/api/trainerBatchesApi";
import type { TrainerTraineeItem } from "@/services/types/trainerBatches.types";
import type {
  BatchFilterItem,
  CourseFilterItem,
} from "@/services/types/trainerCourses.types";
import { cleanDisplayString } from "@/lib/utils";

const ALL = "all";

export default function TrainerReportsPage() {
  // Selector states
  const [batches, setBatches] = useState<BatchFilterItem[]>([]);
  const [courses, setCourses] = useState<CourseFilterItem[]>([]);
  const [loadingSelectors, setLoadingSelectors] = useState(true);

  const [selectedBatchId, setSelectedBatchId] = useState<string>("");
  const [trainees, setTrainees] = useState<TrainerTraineeItem[]>([]);
  const [loadingTrainees, setLoadingTrainees] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Table filters
  const [searchQuery, setSearchQuery] = useState("");
  const [riskOnly, setRiskOnly] = useState(false);
  const [page, setPage] = useState(1);
  const limit = 15;

  // 1. Fetch batches and courses
  useEffect(() => {
    let mounted = true;
    async function loadSelectors() {
      try {
        setLoadingSelectors(true);
        const res = await getTrainerFiltersApi();
        if (!mounted) return;
        setBatches(res.batches || []);
        setCourses(res.courses || []);
        if (res.batches && res.batches.length > 0) {
          setSelectedBatchId(res.batches[0].id);
        }
      } catch (err) {
        console.error("Failed to load report selectors:", err);
      } finally {
        if (mounted) setLoadingSelectors(false);
      }
    }
    loadSelectors();
    return () => {
      mounted = false;
    };
  }, []);

  const selectedBatch = useMemo(
    () => batches.find((b) => b.id === selectedBatchId),
    [batches, selectedBatchId]
  );

  const targetCourseId = selectedBatch?.courseId || "";
  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === targetCourseId),
    [courses, targetCourseId]
  );

  const courseDisplayName =
    selectedCourse?.courseName ||
    selectedCourse?.name ||
    (targetCourseId ? "Associated Course" : "No course found");

  // 2. Fetch real trainees in selected batch
  const loadTrainees = useCallback(async () => {
    if (!selectedBatchId) {
      setTrainees([]);
      return;
    }
    try {
      setLoadingTrainees(true);
      setError(null);
      const res = await getTrainerTraineesApi({
        batchId: selectedBatchId,
        limit: 100, // Fetch full cohort for analytics
      });
      setTrainees(res.data || []);
      setPage(1);
    } catch (err: unknown) {
      console.error("Failed to load trainees for report:", err);
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
      setError(apiErr?.response?.data?.message || apiErr?.message || "Failed to load cohort analytics.");
      setTrainees([]);
    } finally {
      setLoadingTrainees(false);
    }
  }, [selectedBatchId]);

  useEffect(() => {
    loadTrainees();
  }, [loadTrainees]);

  // Aggregate Metrics
  const metrics = useMemo(() => {
    if (trainees.length === 0) {
      return {
        avgProgress: 0,
        avgAttendance: 0,
        avgQuiz: 0,
        atRiskCount: 0,
        totalSessions: 0,
        presentSessions: 0,
      };
    }

    let progressSum = 0;
    let attendanceSum = 0;
    let quizSum = 0;
    let quizCount = 0;
    let atRisk = 0;
    let totalAtt = 0;
    let presentAtt = 0;

    trainees.forEach((t) => {
      progressSum += t.progressPct || 0;
      attendanceSum += t.attendancePct || 0;
      if (t.quizAvgScore != null && t.quizAvgScore > 0) {
        quizSum += t.quizAvgScore;
        quizCount += 1;
      }
      if (t.isAtRisk || (t.attendancePct < 65 && t.attendancePct > 0)) {
        atRisk += 1;
      }
      if (t.attendanceSessions) {
        presentAtt += Number(t.attendanceSessions.present || 0);
        totalAtt += Number(t.attendanceSessions.total || 0);
      }
    });

    return {
      avgProgress: Math.round(progressSum / trainees.length),
      avgAttendance: Math.round(attendanceSum / trainees.length),
      avgQuiz: quizCount > 0 ? Math.round(quizSum / quizCount) : 0,
      atRiskCount: atRisk,
      totalSessions: totalAtt,
      presentSessions: presentAtt,
    };
  }, [trainees]);

  // Progress buckets for Bar Chart
  const progressBuckets = useMemo(() => {
    return [
      { label: "0-25%", count: trainees.filter((t) => (t.progressPct || 0) < 25).length },
      { label: "25-50%", count: trainees.filter((t) => (t.progressPct || 0) >= 25 && (t.progressPct || 0) < 50).length },
      { label: "50-75%", count: trainees.filter((t) => (t.progressPct || 0) >= 50 && (t.progressPct || 0) < 75).length },
      { label: "75-100%", count: trainees.filter((t) => (t.progressPct || 0) >= 75).length },
    ];
  }, [trainees]);

  // Quiz buckets for assessment card
  const quizBuckets = useMemo(() => {
    return [
      { label: "< 60%", count: trainees.filter((t) => (t.quizAvgScore || 0) < 60).length, color: "#E11D48" },
      { label: "60-74%", count: trainees.filter((t) => (t.quizAvgScore || 0) >= 60 && (t.quizAvgScore || 0) < 75).length, color: "#D97706" },
      { label: "75-89%", count: trainees.filter((t) => (t.quizAvgScore || 0) >= 75 && (t.quizAvgScore || 0) < 90).length, color: "#2563EB" },
      { label: "90-100%", count: trainees.filter((t) => (t.quizAvgScore || 0) >= 90).length, color: "#059669" },
    ];
  }, [trainees]);

  // Filtered roster for table
  const filteredTrainees = useMemo(() => {
    return trainees.filter((t) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        q === "" ||
        (t.name && t.name.toLowerCase().includes(q)) ||
        (t.email && t.email.toLowerCase().includes(q));

      const matchesRisk = !riskOnly || t.isAtRisk || (t.attendancePct < 65 && t.attendancePct > 0);
      return matchesSearch && matchesRisk;
    });
  }, [trainees, searchQuery, riskOnly]);

  const totalPages = Math.ceil(filteredTrainees.length / limit) || 1;
  const paginatedTrainees = useMemo(() => {
    const start = (page - 1) * limit;
    return filteredTrainees.slice(start, start + limit);
  }, [filteredTrainees, page, limit]);

  // Native CSV Export
  const handleExportCSV = () => {
    if (trainees.length === 0) return;

    const headers = [
      "Trainee ID",
      "Full Name",
      "Email Address",
      "Cohort Name",
      "Course Track",
      "Progress %",
      "Modules Completed",
      "Total Modules",
      "Quiz Average %",
      "Attendance %",
      "At Risk Status",
    ];

    const rows = trainees.map((t) => [
      `"${t.id}"`,
      `"${t.name || ""}"`,
      `"${t.email || ""}"`,
      `"${t.batchName || ""}"`,
      `"${t.courseName || ""}"`,
      t.progressPct || 0,
      t.completedModules || 0,
      t.totalModules || 0,
      t.quizAvgScore || 0,
      t.attendancePct || 0,
      t.isAtRisk ? "YES" : "NO",
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    const filename = `${selectedBatch ? cleanDisplayString(selectedBatch.batchName || selectedBatch.name) : "cohort"}_report.csv`;
    link.setAttribute("download", filename.toLowerCase().replace(/\s+/g, "_"));
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#233047]">
            Performance Reports
          </h1>
          <p className="mt-1 text-sm text-[#8C7A70]">
            Comprehensive cohort progress, attendance analytics, assessment scores, and completion metrics.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {trainees.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportCSV}
              className="h-10 rounded-xl border-[#F0EAE6] text-xs font-semibold text-[#233047] hover:bg-white bg-white shadow-xs gap-1.5"
            >
              <Download className="size-3.5 text-[#DE896A]" />
              <span>Export CSV</span>
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={loadTrainees}
            disabled={loadingTrainees}
            className="h-10 rounded-xl border-[#F0EAE6] text-xs font-semibold text-[#233047] hover:bg-white bg-white shadow-xs gap-1.5"
          >
            <RefreshCw className={`size-3.5 text-[#DE896A] ${loadingTrainees ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* Cohort Selector & Course Mapping Bar */}
      <div className="rounded-2xl border border-[#F0EAE6] bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="size-4 text-[#DE896A]" />
            <span className="text-xs font-bold uppercase tracking-wider text-[#233047]">
              Select Target Cohort
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Batch Selector */}
            <div className="w-full sm:w-60">
              <Select
                value={selectedBatchId}
                onValueChange={(val) => setSelectedBatchId(val)}
                disabled={loadingSelectors || batches.length === 0}
              >
                <SelectTrigger className="h-10 rounded-xl border-[#F0EAE6] bg-white text-xs font-semibold text-[#233047] shadow-xs">
                  <SelectValue placeholder="Select Cohort" />
                </SelectTrigger>
                <SelectContent className="w-full min-w-[240px]">
                  {batches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {cleanDisplayString(b.batchName || b.name || "Batch")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Course Display Tag */}
            <div className="rounded-xl border border-[#F0EAE6] bg-[#FAF7F5] px-3.5 py-2 flex items-center gap-2">
              <BookOpen className="size-3.5 text-[#DE896A]" />
              <span className="text-xs font-bold text-[#233047] truncate max-w-[220px]">
                {cleanDisplayString(courseDisplayName)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Summary Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-[#F0EAE6] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-[#8C7A70]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Avg. Progress</span>
            <TrendingUp className="size-4 text-[#DE896A]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#233047]">{metrics.avgProgress}%</p>
          <p className="mt-1 text-[11px] text-[#8C7A70]">Across curriculum modules</p>
        </div>

        <div className="rounded-2xl border border-[#F0EAE6] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-[#8C7A70]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Attendance Rate</span>
            <CalendarCheck className="size-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-emerald-700">{metrics.avgAttendance}%</p>
          <p className="mt-1 text-[11px] text-[#8C7A70]">Cumulative sessions verified</p>
        </div>

        <div className="rounded-2xl border border-[#F0EAE6] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-[#8C7A70]">
            <span className="text-[11px] font-bold uppercase tracking-wider">Quiz Average</span>
            <Award className="size-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-amber-700">{metrics.avgQuiz}%</p>
          <p className="mt-1 text-[11px] text-[#8C7A70]">Assessment evaluations</p>
        </div>

        <div className="rounded-2xl border border-[#F0EAE6] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-[#8C7A70]">
            <span className="text-[11px] font-bold uppercase tracking-wider">At-Risk Trainees</span>
            <AlertTriangle className="size-4 text-rose-500" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-rose-600">{metrics.atRiskCount}</p>
          <p className="mt-1 text-[11px] text-[#8C7A70]">Below 65% attendance/score</p>
        </div>
      </div>

      {/* Visual Analytics Grid: 3 Responsive Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Progress Buckets */}
        <Card className="p-5 rounded-2xl border-[#F0EAE6] bg-white shadow-xs">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#233047] flex items-center gap-1.5">
            <Layers className="size-3.5 text-[#DE896A]" />
            <span>Completion Distribution</span>
          </h3>
          <p className="text-[11px] text-[#8C7A70] mt-0.5">Trainee count by curriculum tier</p>

          <div className="mt-4 space-y-3">
            {progressBuckets.map((bucket) => {
              const pct = trainees.length > 0 ? Math.round((bucket.count / trainees.length) * 100) : 0;
              return (
                <div key={bucket.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#233047]">
                    <span>{bucket.label}</span>
                    <span className="text-[#8C7A70]">
                      {bucket.count} ({pct}%)
                    </span>
                  </div>
                  <ProgressBar value={pct} barClassName="bg-[#DE896A]" />
                </div>
              );
            })}
          </div>
        </Card>

        {/* Quiz Performance Buckets */}
        <Card className="p-5 rounded-2xl border-[#F0EAE6] bg-white shadow-xs">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#233047] flex items-center gap-1.5">
            <Award className="size-3.5 text-amber-600" />
            <span>Assessment Score Tiers</span>
          </h3>
          <p className="text-[11px] text-[#8C7A70] mt-0.5">Performance bracket breakdown</p>

          <div className="mt-4 space-y-3">
            {quizBuckets.map((bucket) => {
              const pct = trainees.length > 0 ? Math.round((bucket.count / trainees.length) * 100) : 0;
              return (
                <div key={bucket.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#233047]">
                    <span>{bucket.label}</span>
                    <span className="text-[#8C7A70]">
                      {bucket.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#FAF7F5]">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${pct}%`, backgroundColor: bucket.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Attendance Summary */}
        <Card className="p-5 rounded-2xl border-[#F0EAE6] bg-white shadow-xs">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#233047] flex items-center gap-1.5">
            <CalendarCheck className="size-3.5 text-emerald-600" />
            <span>Attendance Summary</span>
          </h3>
          <p className="text-[11px] text-[#8C7A70] mt-0.5">Verified session participation</p>

          <div className="mt-4 flex flex-col items-center justify-center p-3 rounded-xl bg-[#FAF7F5] border border-[#F0EAE6]">
            <p className="text-3xl font-extrabold text-[#233047]">{metrics.avgAttendance}%</p>
            <p className="text-xs font-semibold text-emerald-700 mt-1">Average Presence Rate</p>
            <div className="mt-3 w-full border-t border-[#F0EAE6] pt-2 flex items-center justify-around text-xs font-semibold">
              <div className="text-center">
                <span className="text-[10px] uppercase text-[#8C7A70] block">Present Logs</span>
                <span className="text-emerald-700 font-bold">{metrics.presentSessions}</span>
              </div>
              <div className="text-center">
                <span className="text-[10px] uppercase text-[#8C7A70] block">Total Sessions</span>
                <span className="text-[#233047] font-bold">{metrics.totalSessions}</span>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Trainee Roster Table Section */}
      <Card className="rounded-2xl border border-[#F0EAE6] bg-white p-4 shadow-xs space-y-4">
        {/* Table Toolbar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 min-w-[240px]">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#8C7A70]"
            />
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search trainees by name or email..."
              aria-label="Search trainees by name or email"
              className="h-10 w-full rounded-xl border-[#F0EAE6] bg-[#FFFBF9] pl-10 pr-9 text-xs font-medium text-[#233047] placeholder:text-[#B7A79D] focus:border-[#DE896A] focus:bg-white focus:ring-2 focus:ring-[#DE896A]/20 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#8C7A70] hover:text-[#233047] cursor-pointer"
                aria-label="Clear search"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant={riskOnly ? "default" : "outline"}
              size="sm"
              onClick={() => {
                setRiskOnly(!riskOnly);
                setPage(1);
              }}
              className={`h-10 rounded-xl text-xs font-semibold gap-1.5 ${
                riskOnly
                  ? "bg-rose-600 text-white hover:bg-rose-700"
                  : "border-[#F0EAE6] text-[#233047] hover:bg-[#FAF7F5]"
              }`}
            >
              <AlertTriangle className="size-3.5" />
              <span>At-Risk Only ({metrics.atRiskCount})</span>
            </Button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-xl border border-[#F0EAE6]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#F0EAE6] bg-[#FAF7F5] text-[11px] font-bold uppercase tracking-wider text-[#8C7A70]">
                <th className="py-3 px-4">Trainee</th>
                <th className="py-3 px-4 text-center">Modules</th>
                <th className="py-3 px-4">Curriculum Progress</th>
                <th className="py-3 px-4 text-center">Quiz Average</th>
                <th className="py-3 px-4 text-center">Attendance</th>
                <th className="py-3 px-4 text-center">Risk Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EAE6] text-xs">
              {loadingTrainees ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="size-9 rounded-full bg-slate-200" />
                        <div className="space-y-1.5">
                          <div className="h-3 w-32 rounded bg-slate-200" />
                          <div className="h-2.5 w-44 rounded bg-slate-100" />
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <div className="h-3 w-12 mx-auto rounded bg-slate-100" />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="h-3 w-32 rounded bg-slate-100" />
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <div className="h-3 w-12 mx-auto rounded bg-slate-100" />
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <div className="h-3 w-12 mx-auto rounded bg-slate-100" />
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <div className="h-5 w-16 mx-auto rounded bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : error ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center">
                    <p className="text-xs font-semibold text-rose-600">{error}</p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={loadTrainees}
                      className="mt-2 h-8 text-xs font-semibold"
                    >
                      Retry
                    </Button>
                  </td>
                </tr>
              ) : paginatedTrainees.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#8C7A70]">
                    No trainees match the current filters.
                  </td>
                </tr>
              ) : (
                paginatedTrainees.map((t, idx) => {
                  const isRisk = t.isAtRisk || (t.attendancePct < 65 && t.attendancePct > 0);
                  return (
                    <tr key={t.id ? `${t.id}_${t.batchId || ""}_${idx}` : `trainee_${idx}`} className="hover:bg-[#FFFBF9] transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <Avatar
                            initials={getInitials(t.name)}
                            className="size-8 rounded-full bg-[#FAF7F5] text-xs font-bold text-[#DE896A] border border-[#F0EAE6]"
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-[#233047] truncate">{t.name}</p>
                            <p className="text-[11px] text-[#8C7A70] truncate">{t.email}</p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 text-center font-semibold text-[#233047]">
                        {t.completedModules || 0} / {t.totalModules || 0}
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#233047] w-8">{t.progressPct || 0}%</span>
                          <div className="w-24">
                            <ProgressBar value={t.progressPct || 0} barClassName="bg-[#DE896A]" />
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 text-center font-bold text-[#233047]">
                        {t.quizAvgScore != null ? `${t.quizAvgScore}%` : "—"}
                      </td>

                      <td className="py-3 px-4 text-center">
                        <span
                          className={`font-bold ${
                            t.attendancePct >= 80
                              ? "text-emerald-700"
                              : t.attendancePct >= 65
                              ? "text-amber-700"
                              : "text-rose-700"
                          }`}
                        >
                          {t.attendancePct}%
                        </span>
                      </td>

                      <td className="py-3 px-4 text-center">
                        {isRisk ? (
                          <Badge variant="destructive" className="text-[10px] font-bold">
                            At Risk
                          </Badge>
                        ) : (
                          <Badge variant="default" className="text-[10px] font-semibold bg-emerald-50 text-emerald-700 border-emerald-200">
                            On Track
                          </Badge>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="pt-2 flex justify-center">
            <Pagination
              page={page}
              totalPages={totalPages}
              total={filteredTrainees.length}
              limit={limit}
              onPageChange={setPage}
            />
          </div>
        )}
      </Card>
    </div>
  );
}
