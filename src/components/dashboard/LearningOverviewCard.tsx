import React from "react";
import Link from "next/link";
import { Sparkles, Boxes, UserCheck, ClipboardList, FileText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { cn } from "@/lib/utils";

interface LearningOverviewCardProps {
  className?: string;
}

const ACTIONS = [
  {
    label: "Modules",
    hint: "Topics & content",
    href: "/trainer/content/modules",
    icon: Boxes,
  },
  {
    label: "Attendance",
    hint: "Mark sessions",
    href: "/trainer/attendance",
    icon: UserCheck,
  },
  {
    label: "Quizzes",
    hint: "Create & manage",
    href: "/trainer/quizzes",
    icon: ClipboardList,
  },
  {
    label: "Materials",
    hint: "Share files & links",
    href: "/trainer/content/documents",
    icon: FileText,
  },
] as const;

export function LearningOverviewCard({ className }: LearningOverviewCardProps) {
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
          <Sparkles className="h-4 w-4 stroke-[1.75]" />
        </span>
        <div className="min-w-0">
          <CardTitle className="truncate text-[15px] font-semibold leading-5 text-[#142B49]">
            Quick actions
          </CardTitle>
          <p className="mt-0.5 truncate text-[12px] font-normal leading-4 text-[#64748B]">
            Shortcuts to frequent tasks
          </p>
        </div>
      </CardHeader>

      <CardContent className="grid flex-1 grid-cols-1 content-start gap-2.5 p-4 sm:grid-cols-2">
        {ACTIONS.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              className="group flex min-w-0 items-center gap-2.5 rounded-[8px] border border-[#E5E7EB] bg-white px-3 py-2.5 transition-colors hover:border-[#DE896A]/55 hover:bg-[#FDF8F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
            >
              <span
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A] transition-colors group-hover:bg-white"
              >
                <Icon className="h-4 w-4 stroke-[1.75]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold leading-4 text-[#142B49] group-hover:text-[#8C4438]">
                  {item.label}
                </span>
                <span className="mt-0.5 block truncate text-[11.5px] leading-4 text-[#64748B]">
                  {item.hint}
                </span>
              </span>
            </Link>
          );
        })}
      </CardContent>
    </Card>
  );
}
