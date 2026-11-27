import React from "react";
import Link from "next/link";
import { UserCheck, CalendarClock } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/utils";
import { DashboardSummary } from "@/services/types/trainerDashboard.types";

interface MyAttendanceCardProps {
  summary: DashboardSummary;
  className?: string;
}

/**
 * Attendance across the trainer's batches. The backend dashboard reports two figures only:
 * the average attendance percentage and the number of class sessions in the last 30 days.
 * Nothing else (present/absent counts) is available, so nothing else is shown.
 */
export function MyAttendanceCard({ summary, className }: MyAttendanceCardProps) {
  const sessions = summary.myAttendance?.totalSessions ?? 0;
  const pct = sessions > 0 && typeof summary.averageAttendance === "number" ? Math.round(summary.averageAttendance * 10) / 10 : null;

  return (
    <Card className={cn("w-full min-w-0 max-w-full rounded-xl sm:rounded-2xl border border-[#F0DED4] bg-white p-3.5 sm:p-4 shadow-xs flex flex-col", className)}>
      <div className="flex items-center justify-between pb-2.5 border-b border-[#F5E2DA]/80">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FBECE7] text-[#DE896A]">
            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <h2 className="text-sm font-semibold text-[#3A2A22]">Batch attendance</h2>
        </div>
        {pct !== null ? <Badge tone={pct >= 75 ? "green" : "amber"} className="tabular-nums">{pct}%</Badge> : <Badge tone="neutral">No data yet</Badge>}
      </div>

      {pct !== null ? (
        <div className="mt-3 space-y-3">
          <div>
            <p className="text-3xl font-semibold tabular-nums leading-none text-[#2E1F18]">{pct}%</p>
            <p className="mt-1 text-xs text-[#8C7A70]">Average attendance across your batches</p>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#F5E2DA]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Average attendance">
            <div className="h-full rounded-full bg-[#DE896A]" style={{ width: `${Math.min(pct, 100)}%` }} />
          </div>
          <p className="text-xs text-[#8C7A70] tabular-nums">{sessions} class session{sessions === 1 ? "" : "s"} in the last 30 days</p>
        </div>
      ) : (
        <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-[#F0DED4] bg-[#FAF5F2] p-3">
          <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-[#DE896A]" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#3A2A22]">No attendance recorded yet</p>
            <p className="mt-0.5 text-xs text-[#8C7A70]">Take attendance for a class session and the average appears here.</p>
            <Link href="/trainer/attendance" className="mt-1.5 inline-block text-xs font-semibold text-[#C26D4D] hover:underline">Go to attendance</Link>
          </div>
        </div>
      )}
    </Card>
  );
}
