import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { Card } from "@/components/ui/Card";

/** Submissions waiting for the trainer's marks (dashboard figure: submissionsAwaitingEvaluation). */
export function PendingEvaluationsCard({ count }: { count: number }) {
  return (
    <Card className="w-full min-w-0 max-w-full rounded-xl sm:rounded-2xl border border-[#F0DED4] bg-white p-3.5 sm:p-4 shadow-xs flex flex-col">
      <div className="flex items-center gap-2 pb-2.5 border-b border-[#F5E2DA]/80">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FBECE7] text-[#DE896A]"><ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" /></div>
        <h2 className="text-sm font-semibold text-[#3A2A22]">Pending evaluations</h2>
      </div>
      <div className="mt-3">
        <p className="text-3xl font-semibold tabular-nums leading-none text-[#2E1F18]">{count}</p>
        <p className="mt-1 text-xs text-[#8C7A70]">{count === 0 ? "No submissions are waiting for your marks." : `Submission${count === 1 ? "" : "s"} waiting for your marks.`}</p>
        <Link href="/trainer/reports" className="mt-3 inline-block text-xs font-semibold text-[#C26D4D] hover:underline">{count === 0 ? "Open reports" : "Review submissions"}</Link>
      </div>
    </Card>
  );
}
