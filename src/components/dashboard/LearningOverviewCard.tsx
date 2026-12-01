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
        "h-full w-full min-w-0 max-w-full rounded-[8px] border border-[#E5E7EB] bg-white p-3.5 shadow-none flex flex-col",
        className
      )}
    >
      <div className="flex items-center gap-2 pb-2.5 border-b border-[#E5E7EB]">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-[#FDF3F0] text-[#DE896A]">
          <Sparkles className="h-4 w-4" aria-hidden="true" />
        </div>
        <h2 className="text-[14.5px] font-semibold text-[#142B49]">
          Quick actions
        </h2>
      </div>

      <div className="grid grid-cols-2 gap-2 mt-3">
        <Link
          href="/trainer/content/modules"
          className="flex h-8 items-center gap-2 rounded-[6px] border border-[#E5E7EB] bg-white px-2.5 hover:bg-[#FDF3F0] hover:border-[#DE896A]/40 hover:text-[#8C4438] transition-colors text-[12.5px] font-medium text-[#142B49] min-w-0 truncate"
        >
          <Boxes className="h-4 w-4 text-[#DE896A] shrink-0" aria-hidden="true" />
          <span className="truncate">Modules</span>
        </Link>
        <Link
          href="/trainer/attendance"
          className="flex h-8 items-center gap-2 rounded-[6px] border border-[#E5E7EB] bg-white px-2.5 hover:bg-[#FDF3F0] hover:border-[#DE896A]/40 hover:text-[#8C4438] transition-colors text-[12.5px] font-medium text-[#142B49] min-w-0 truncate"
        >
          <UserCheck className="h-4 w-4 text-[#DE896A] shrink-0" aria-hidden="true" />
          <span className="truncate">Attendance</span>
        </Link>
        <Link
          href="/trainer/quizzes"
          className="flex h-8 items-center gap-2 rounded-[6px] border border-[#E5E7EB] bg-white px-2.5 hover:bg-[#FDF3F0] hover:border-[#DE896A]/40 hover:text-[#8C4438] transition-colors text-[12.5px] font-medium text-[#142B49] min-w-0 truncate"
        >
          <ClipboardList className="h-4 w-4 text-[#DE896A] shrink-0" aria-hidden="true" />
          <span className="truncate">Quizzes</span>
        </Link>
        <Link
          href="/trainer/content/documents"
          className="flex h-8 items-center gap-2 rounded-[6px] border border-[#E5E7EB] bg-white px-2.5 hover:bg-[#FDF3F0] hover:border-[#DE896A]/40 hover:text-[#8C4438] transition-colors text-[12.5px] font-medium text-[#142B49] min-w-0 truncate"
        >
          <FileText className="h-4 w-4 text-[#DE896A] shrink-0" aria-hidden="true" />
          <span className="truncate">Materials</span>
        </Link>
      </div>
    </Card>
  );
}
