import React from "react";
import Link from "next/link";
import { ArrowRight, UserCheck, CalendarClock } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { cn } from "@/lib/utils";
import { DashboardSummary } from "@/services/types/trainerDashboard.types";

interface MyAttendanceCardProps {
  summary: DashboardSummary;
  className?: string;
}

/**
 * Attendance overview across the trainer's batches in the active institution scope.
 */
export function MyAttendanceCard({ summary, className }: MyAttendanceCardProps) {
  const sessions = summary.myAttendance?.totalSessions ?? 0;
  const recordedCount = summary.attendanceRecordedCount ?? sessions;
  const pct =
    recordedCount > 0 && typeof summary.averageAttendance === "number"
      ? Math.round(summary.averageAttendance * 10) / 10
      : null;

  const pctTone =
    pct !== null && pct >= 75
      ? "text-emerald-700"
      : pct !== null && pct >= 50
        ? "text-[#142B49]"
        : "text-amber-700";
  const barTone =
    pct !== null && pct >= 75
      ? "bg-emerald-500"
      : pct !== null && pct >= 50
        ? "bg-[#DE896A]"
        : "bg-amber-500";

  return (
    <Card
      className={cn(
        "flex h-full w-full min-w-0 max-w-full flex-col overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white shadow-none",
        className
      )}
    >
      <CardHeader className="flex flex-row items-center gap-2.5 space-y-0 border-b border-[#E5E7EB] bg-[#F8FAFC] px-4 py-3">
        <span
          aria-hidden="true"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
        >
          <UserCheck className="h-4 w-4 stroke-[1.75]" />
        </span>
        <div className="min-w-0">
          <CardTitle className="truncate text-[15px] font-semibold leading-5 text-[#142B49]">
            Batch attendance
          </CardTitle>
          <p className="mt-0.5 truncate text-[12px] font-normal leading-4 text-[#64748B]">
            Average across last 30 days
          </p>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col p-4">
        {pct !== null ? (
          <div className="flex flex-1 flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <p className={cn("text-[28px] font-semibold leading-8 tabular-nums", pctTone)}>
                  {pct}%
                </p>
                <span className="rounded-[5px] border border-[#E5E7EB] bg-[#F8FAFC] px-2 py-0.5 text-[11.5px] font-medium text-[#64748B] tabular-nums">
                  {sessions} session{sessions === 1 ? "" : "s"}
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                <div
                  className={cn("h-full rounded-full transition-[width] duration-300", barTone)}
                  style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                />
              </div>

              <p className="text-[12.5px] text-[#64748B]">
                Average trainee attendance recorded in the past 30 days.
              </p>
            </div>

            <div className="border-t border-[#F1F5F9] pt-3">
              <Link
                href="/trainer/attendance"
                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#8C4438] hover:text-[#3F1C16] hover:underline"
              >
                <span>Go to attendance</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-start justify-between gap-3 rounded-[8px] border border-dashed border-[#E2E8F0] bg-[#F8FAFC]/70 p-4">
            <div className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
              >
                <CalendarClock className="h-4 w-4 stroke-[1.75]" />
              </span>
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold leading-5 text-[#142B49]">
                  No attendance recorded yet
                </p>
                <p className="mt-1 text-[12.5px] leading-[18px] text-[#64748B]">
                  Mark attendance in a class session to see cohort averages here.
                </p>
              </div>
            </div>

            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-8 rounded-[6px] bg-white px-3 text-[12px] font-medium text-[#142B49] hover:border-[#DE896A]/50 hover:bg-[#FDF3F0] hover:text-[#8C4438]"
            >
              <Link href="/trainer/attendance">
                <span>Go to attendance</span>
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
