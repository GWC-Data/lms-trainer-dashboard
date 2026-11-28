import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { Card } from "@/components/ui/Card";

/** Submissions waiting for the trainer's marks (dashboard figure: submissionsAwaitingEvaluation). */
export function PendingEvaluationsCard({ count }: { count: number }) {
  return (
    <Card className="h-full w-full min-w-0 max-w-full rounded-2xl border border-[#F2DED2] bg-white p-5 shadow-[0_2px_10px_rgba(23,43,69,0.05)] flex flex-col">
      <div className="flex items-center gap-2.5 pb-3 border-b border-[#F2DED2]/80">
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FFF1E8] text-[#F36B16]"><ClipboardCheck className="h-4 w-4" aria-hidden="true" /></div>
        <h2 className="text-[17px] font-semibold text-[#172B45]">Pending evaluations</h2>
      </div>
      <div className="mt-4">
        <p className="text-3xl font-bold tabular-nums leading-none text-[#172B45]">{count}</p>
        <p className="mt-1.5 text-xs text-[#64748B]">{count === 0 ? "No submissions are waiting for your marks." : `Submission${count === 1 ? "" : "s"} waiting for your marks.`}</p>
        <Link href="/trainer/reports" className="mt-3 inline-block text-xs font-semibold text-[#F36B16] hover:text-[#E85D0B] hover:underline">{count === 0 ? "Open reports" : "Review submissions"}</Link>
      </div>
    </Card>
  );
}
