import React from "react";
import Link from "next/link";
import { UserCheck, CalendarClock } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { cn } from "@/lib/utils";
import { DashboardSummary } from "@/services/types/trainerDashboard.types";

interface MyAttendanceCardProps {
  summary: DashboardSummary;
  className?: string;
}

/**
 * Attendance across the trainer's batches. The backend dashboard reports two figures only:
 * the average attendance percentage and the number of class sessions in the last 30 days.
 */
export function MyAttendanceCard({ summary, className }: MyAttendanceCardProps) {
  const sessions = summary.myAttendance?.totalSessions ?? 0;
  const pct =
    sessions > 0 && typeof summary.averageAttendance === "number"
      ? Math.round(summary.averageAttendance * 10) / 10
      : null;
  const pctTone = pct !== null && pct >= 75 ? "text-emerald-700" : pct !== null ? "text-amber-700" : "text-[#142B49]";

  return (
    <Card className={cn("h-full w-full min-w-0 max-w-full rounded-[8px] border border-[#E5E7EB] bg-white p-3.5 shadow-none flex flex-col", className)}>
      <div className="flex items-center gap-2 pb-2.5 border-b border-[#E5E7EB]">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-[#FDF3F0] text-[#DE896A]">
          <UserCheck className="h-4 w-4" aria-hidden="true" />
        </div>
        <h2 className="text-[14.5px] font-semibold text-[#142B49]">Batch attendance</h2>
      </div>

      {pct !== null ? (
        <div className="mt-2.5 flex flex-col gap-1.5">
          <p className={`text-[24px] font-semibold tabular-nums leading-7 ${pctTone}`}>{pct}%</p>
          <p className="text-[12px] text-[#64748B]">Average batch attendance</p>
          <p className="text-[12px] text-[#64748B] tabular-nums">
            {sessions} class session{sessions === 1 ? "" : "s"} in the last 30 days
          </p>
        </div>
      ) : (
        <div className="mt-2.5 flex items-start gap-2.5 rounded-[6px] border border-[#E5E7EB] bg-[#FDF3F0] p-3">
          <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-[#DE896A]" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-[#142B49]">No attendance recorded yet</p>
            <p className="mt-0.5 text-[12px] text-[#64748B]">
              Take attendance for a class session and the average appears here.
            </p>
            <Link href="/trainer/attendance" className="mt-1.5 inline-block text-[12px] font-medium text-[#8C4438] hover:underline">
              Go to attendance
            </Link>
          </div>
        </div>
      )}
    </Card>
  );
}
