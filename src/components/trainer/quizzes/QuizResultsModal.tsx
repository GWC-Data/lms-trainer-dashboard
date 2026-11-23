"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/Dialog";
import { Badge } from "@/components/ui/Badge";
import { Avatar, getInitials } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
import { getQuizResultsApi } from "@/services/api/trainerQuizzesApi";
import type { BackendQuizItem, QuizResultsResponse } from "@/services/types/trainerQuizzes.types";
import {
  Users,
  CheckCircle2,
  Clock,
  Award,
  AlertCircle,
  Search,
  Download,
  X,
  RefreshCw,
} from "lucide-react";
import { cleanDisplayString } from "@/lib/utils";

interface QuizResultsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quiz: BackendQuizItem | null;
}

function formatDate(dateStr?: string | null): string {
  if (!dateStr) return "Not submitted";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return "Recently";
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "Recently";
  }
}

export function QuizResultsModal({ open, onOpenChange, quiz }: QuizResultsModalProps) {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<QuizResultsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const loadData = useCallback(async (quizId: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await getQuizResultsApi(quizId);
      setData(res);
    } catch (err: unknown) {
      console.error("Error loading quiz results:", err);
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string };
      setError(apiErr?.response?.data?.message || apiErr?.message || "Failed to load quiz results.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open && quiz?.id) {
      loadData(quiz.id);
      setSearchQuery("");
      setStatusFilter("all");
    } else if (!open) {
      setData(null);
      setError(null);
    }
  }, [open, quiz?.id, loadData]);

  const resultsList = useMemo(() => data?.results || [], [data?.results]);

  const filteredResults = useMemo(() => {
    return resultsList.filter((r) => {
      const matchesSearch =
        searchQuery.trim() === "" ||
        (r.traineeName && r.traineeName.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (r.traineeEmail && r.traineeEmail.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (r.traineeCustomId && r.traineeCustomId.toLowerCase().includes(searchQuery.toLowerCase()));

      const isPassed =
        r.status === "passed" ||
        (r.percentage !== undefined && r.percentage !== null && r.percentage >= 60);

      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "passed" && isPassed) ||
        (statusFilter === "failed" && !isPassed);

      return matchesSearch && matchesStatus;
    });
  }, [resultsList, searchQuery, statusFilter]);

  const kpis = useMemo(() => {
    const total = resultsList.length;
    let passed = 0;
    resultsList.forEach((r) => {
      if (
        r.status === "passed" ||
        (r.percentage !== undefined && r.percentage !== null && r.percentage >= 60)
      ) {
        passed++;
      }
    });
    const failed = total - passed;
    const rate = total > 0 ? Math.round((passed / total) * 100) : 0;
    return { total, passed, failed, rate };
  }, [resultsList]);

  // CSV Export Function (Zero dependency)
  const handleExportCSV = () => {
    if (resultsList.length === 0) return;

    const headers = ["Trainee Name", "Email", "Custom ID", "Score", "Percentage", "Status", "Date"];
    const rows = resultsList.map((r) => {
      const isPassed =
        r.status === "passed" ||
        (r.percentage !== undefined && r.percentage !== null && r.percentage >= 60);
      return [
        `"${(r.traineeName || "").replace(/"/g, '""')}"`,
        `"${(r.traineeEmail || "").replace(/"/g, '""')}"`,
        `"${(r.traineeCustomId || "").replace(/"/g, '""')}"`,
        r.score !== undefined && r.score !== null ? r.score : "",
        r.percentage !== undefined && r.percentage !== null ? `${r.percentage}%` : "",
        isPassed ? "Passed" : "Failed",
        `"${formatDate(r.submittedAt)}"`,
      ];
    });

    const csvContent = [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `${quiz?.title || "quiz"}_results.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (!quiz) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <div className="flex items-center justify-between pr-6">
            <div>
              <DialogTitle className="text-lg font-bold text-[#233047]">
                Quiz Evaluation &amp; Results
              </DialogTitle>
              <DialogDescription className="text-xs text-[#8C7A70] mt-0.5">
                {quiz.title} • {quiz.batchName || "Assigned Cohort"}
              </DialogDescription>
            </div>
            {resultsList.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCSV}
                className="gap-1.5 h-8 text-xs font-semibold border-[#F0EAE6] text-[#233047] hover:bg-[#FAF7F5]"
              >
                <Download className="h-3.5 w-3.5 text-[#DE896A]" />
                <span>Export CSV</span>
              </Button>
            )}
          </div>
        </DialogHeader>

        {/* KPI Cards */}
        <div className="grid grid-cols-4 gap-2.5 pt-1">
          <div className="rounded-xl border border-[#F0EAE6] bg-[#FAF7F5] p-3 text-center">
            <p className="text-[10px] font-semibold text-[#8C7A70] uppercase">Attempts</p>
            <p className="text-lg font-bold text-[#233047] mt-0.5">{kpis.total}</p>
          </div>
          <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3 text-center">
            <p className="text-[10px] font-semibold text-emerald-700 uppercase">Passed</p>
            <p className="text-lg font-bold text-emerald-700 mt-0.5">{kpis.passed}</p>
          </div>
          <div className="rounded-xl border border-rose-100 bg-rose-50/60 p-3 text-center">
            <p className="text-[10px] font-semibold text-rose-700 uppercase">Failed</p>
            <p className="text-lg font-bold text-rose-700 mt-0.5">{kpis.failed}</p>
          </div>
          <div className="rounded-xl border border-amber-100 bg-amber-50/60 p-3 text-center">
            <p className="text-[10px] font-semibold text-amber-700 uppercase">Pass Rate</p>
            <p className="text-lg font-bold text-amber-700 mt-0.5">{kpis.rate}%</p>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center pt-2">
          <div className="relative flex-1">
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
              className="h-10 w-full rounded-xl border-[#F0EAE6] bg-white pl-10 pr-9 text-xs font-medium text-[#233047] placeholder:text-[#B7A79D] focus:border-[#DE896A] focus:ring-2 focus:ring-[#DE896A]/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#8C7A70] hover:text-[#233047]"
                aria-label="Clear search"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <div className="w-full sm:w-40">
            <Select value={statusFilter} onValueChange={(val) => setStatusFilter(val)}>
              <SelectTrigger className="h-10 rounded-xl border-[#F0EAE6] bg-white text-xs font-semibold text-[#233047]">
                <SelectValue placeholder="All Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Outcomes</SelectItem>
                <SelectItem value="passed">Passed Only</SelectItem>
                <SelectItem value="failed">Failed Only</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Results List */}
        <div className="space-y-2 pt-1 max-h-72 overflow-y-auto pr-1">
          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded-xl border border-[#F0EAE6] bg-[#FAF7F5] p-3 animate-pulse"
                >
                  <div className="h-4 w-36 rounded bg-white" />
                  <div className="h-5 w-16 rounded bg-white" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-center space-y-2">
              <AlertCircle className="mx-auto h-6 w-6 text-red-500" />
              <p className="text-xs text-red-700">{error}</p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => quiz?.id && loadData(quiz.id)}
                className="text-xs gap-1.5"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Retry</span>
              </Button>
            </div>
          ) : filteredResults.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#F0EAE6] bg-[#FAF7F5] p-6 text-center text-xs text-[#8C7A70]">
              {resultsList.length === 0
                ? "No student attempts have been submitted for this quiz yet."
                : "No trainee attempts matched your active filter."}
            </div>
          ) : (
            filteredResults.map((item, idx) => {
              const isPassed =
                item.status === "passed" ||
                (item.percentage !== undefined && item.percentage !== null && item.percentage >= 60);

              return (
                <div
                  key={item.id || item.attemptId || `${item.traineeId || "att"}_${idx}`}
                  className="flex items-center justify-between rounded-xl border border-[#F0EAE6] bg-white p-3 shadow-2xs hover:bg-[#FAF7F5] transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1 pr-3">
                    <Avatar
                      initials={getInitials(item.traineeName)}
                      className="h-8 w-8 text-[11px] font-bold bg-[#DE896A]/20 text-[#DE896A]"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#233047]">
                        {cleanDisplayString(item.traineeName || "Learner")}
                      </p>
                      <p className="truncate text-[10px] text-[#8C7A70]">
                        {item.traineeEmail || "Trainee"}
                        {item.traineeCustomId ? ` • ID: ${item.traineeCustomId}` : ""}
                        {" • Submitted " + formatDate(item.submittedAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <p className="text-xs font-extrabold text-[#233047]">
                        {item.percentage !== undefined && item.percentage !== null
                          ? `${item.percentage}%`
                          : item.score !== undefined && item.score !== null
                          ? `${item.score} pts`
                          : "—"}
                      </p>
                      {item.correctAnswers !== undefined && item.totalQuestions && (
                        <p className="text-[10px] text-[#8C7A70]">
                          {item.correctAnswers}/{item.totalQuestions} correct
                        </p>
                      )}
                    </div>

                    <Badge
                      variant="outline"
                      className={
                        isPassed
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700 text-[10px]"
                          : "border-rose-200 bg-rose-50 text-rose-700 text-[10px]"
                      }
                    >
                      {isPassed ? "Passed" : "Failed"}
                    </Badge>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
