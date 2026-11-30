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
    <Card className={cn("h-full w-full min-w-0 max-w-full rounded-2xl border border-slate-300 bg-white p-5 shadow-md hover:shadow-lg hover:border-orange-400 transition-all flex flex-col", className)}>
      <div className="flex items-center justify-between pb-3 border-b border-slate-200">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-100 text-[#FF6500]">
            <UserCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <h2 className="text-[17px] font-bold text-slate-900">Batch attendance</h2>
        </div>
        {pct !== null ? <Badge tone={pct >= 75 ? "green" : "amber"} className="tabular-nums">{pct}%</Badge> : <Badge tone="neutral">No data yet</Badge>}
      </div>

      {pct !== null ? (
        <div className="mt-4 space-y-3">
          <div>
            <p className="text-3xl font-bold tabular-nums leading-none text-slate-900">{pct}%</p>
            <p className="mt-1.5 text-xs text-slate-600">Average attendance across your batches</p>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#FFF0E6]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Average attendance">
            <div className="h-full rounded-full bg-[#FF6500]" style={{ width: `${Math.min(pct, 100)}%` }} />
          </div>
          <p className="text-xs text-slate-600 tabular-nums">{sessions} class session{sessions === 1 ? "" : "s"} in the last 30 days</p>
        </div>
      ) : (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-[#FF6500]" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900">No attendance recorded yet</p>
            <p className="mt-0.5 text-xs text-slate-600">Take attendance for a class session and the average appears here.</p>
            <Link href="/trainer/attendance" className="mt-2 inline-block text-xs font-semibold text-[#FF6500] hover:text-[#E95400] hover:underline">Go to attendance</Link>
          </div>
        </div>
      )}
    </Card>
  );
}
