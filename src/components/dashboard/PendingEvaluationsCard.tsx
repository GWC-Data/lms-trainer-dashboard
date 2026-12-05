import Link from "next/link";
import { ArrowRight, ClipboardCheck } from "lucide-react";
import { Card } from "@/components/ui/Card";

/** Submissions waiting for the trainer's marks (dashboard figure: submissionsAwaitingEvaluation). */
export function PendingEvaluationsCard({ count }: { count: number }) {
  return (
    <Card className="h-full w-full min-w-0 max-w-full rounded-[8px] border border-[#E5E7EB] bg-white p-3.5 shadow-none flex flex-col">
      <div className="flex items-center gap-2 pb-2.5 border-b border-[#E5E7EB]">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-[#FDF3F0] text-[#DE896A]">
          <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
        </div>
        <h2 className="text-[14.5px] font-semibold text-[#142B49]">Pending evaluations</h2>
      </div>
      <div className="mt-2.5 flex flex-col gap-1.5">
        <p className="text-[24px] font-semibold tabular-nums leading-7 text-[#142B49]">{count}</p>
        <p className="text-[12px] text-[#64748B]">
          {count === 0
            ? "No submissions waiting for review."
            : `Submission${count === 1 ? "" : "s"} waiting for review.`}
        </p>
        <Link
          href="/trainer/reports"
          className="mt-1 inline-flex w-fit items-center gap-1 text-[12.5px] font-medium text-[#8C4438] hover:text-[#3F1C16] hover:underline"
        >
          <span>View reports</span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </Link>
      </div>
    </Card>
  );
}
