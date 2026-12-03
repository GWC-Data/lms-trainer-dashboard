import Link from "next/link";
import { ArrowRight, ClipboardCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";

/** Submissions waiting for the trainer's marks (dashboard figure: submissionsAwaitingEvaluation). */
export function PendingEvaluationsCard({ count }: { count: number }) {
  return (
    <Card className="flex h-full w-full min-w-0 max-w-full flex-col overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white shadow-none">
      <CardHeader className="flex flex-row items-center gap-2.5 space-y-0 border-b border-[#E5E7EB] bg-[#F8FAFC] px-4 py-3">
        <span
          aria-hidden="true"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
        >
          <ClipboardCheck className="h-4 w-4 stroke-[1.75]" />
        </span>
        <div className="min-w-0">
          <CardTitle className="truncate text-[15px] font-semibold leading-5 text-[#142B49]">
            Pending evaluations
          </CardTitle>
          <p className="mt-0.5 truncate text-[12px] font-normal leading-4 text-[#64748B]">
            Submissions awaiting review
          </p>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between gap-4 p-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[28px] font-semibold leading-8 tabular-nums text-[#142B49]">
              {count}
            </p>
            <span
              className={
                count === 0
                  ? "inline-flex items-center rounded-[5px] border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700"
                  : "inline-flex items-center rounded-[5px] border border-[#F5D0C5] bg-[#FDF3F0] px-2 py-0.5 text-[11px] font-medium text-[#8C4438]"
              }
            >
              {count === 0 ? "All caught up" : "Needs review"}
            </span>
          </div>

          <p className="text-[12.5px] leading-[18px] text-[#64748B]">
            {count === 0
              ? "No submissions are waiting for marks right now."
              : `${count} submission${count === 1 ? "" : "s"} waiting for marks.`}
          </p>
        </div>

        <div className="border-t border-[#F1F5F9] pt-3">
          <Link
            href="/trainer/reports"
            className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#8C4438] hover:text-[#3F1C16] hover:underline"
          >
            <span>View reports</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
