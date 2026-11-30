import React from "react";
import Link from "next/link";
import { Sparkles, Boxes, UserCheck, ClipboardList, FileText } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { cn } from "@/lib/utils";

interface LearningOverviewCardProps {
  className?: string;
}

export function LearningOverviewCard({ className }: LearningOverviewCardProps) {
  return (
    <Card
      className={cn(
        "h-full w-full min-w-0 max-w-full rounded-2xl border border-slate-300 bg-white p-5 shadow-md hover:shadow-lg hover:border-orange-400 transition-all flex flex-col",
        className
      )}
    >
      <div>
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-100 text-[#FF6500]">
              <Sparkles className="h-4 w-4" />
            </div>
            <h2 className="text-[17px] font-bold text-slate-900">
              Quick actions
            </h2>
          </div>
        </div>

        <div className="mt-3">
          <p className="text-xs text-slate-600 leading-relaxed">
            Jump to the tasks you use most.
          </p>
        </div>
      </div>

      {/* 2-column clean grid for quick actions */}
      <div className="grid grid-cols-2 gap-2.5 mt-4 pt-3 border-t border-slate-200">
        <Link
          href="/trainer/content/modules"
          className="flex h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 hover:bg-[#FFF0E6] hover:border-orange-400 hover:text-[#FF6500] transition-all text-xs font-semibold text-slate-900 min-w-0 truncate"
        >
          <Boxes className="h-4 w-4 text-[#FF6500] shrink-0" />
          <span className="truncate">Modules</span>
        </Link>
        <Link
          href="/trainer/attendance"
          className="flex h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 hover:bg-[#FFF0E6] hover:border-orange-400 hover:text-[#FF6500] transition-all text-xs font-semibold text-slate-900 min-w-0 truncate"
        >
          <UserCheck className="h-4 w-4 text-[#FF6500] shrink-0" />
          <span className="truncate">Attendance</span>
        </Link>
        <Link
          href="/trainer/assessments"
          className="flex h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 hover:bg-[#FFF0E6] hover:border-orange-400 hover:text-[#FF6500] transition-all text-xs font-semibold text-slate-900 min-w-0 truncate"
        >
          <ClipboardList className="h-4 w-4 text-[#FF6500] shrink-0" />
          <span className="truncate">Quizzes</span>
        </Link>
        <Link
          href="/trainer/content/documents"
          className="flex h-10 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 hover:bg-[#FFF0E6] hover:border-orange-400 hover:text-[#FF6500] transition-all text-xs font-semibold text-slate-900 min-w-0 truncate"
        >
          <FileText className="h-4 w-4 text-[#FF6500] shrink-0" />
          <span className="truncate">Materials</span>
        </Link>
      </div>
    </Card>
  );
}
