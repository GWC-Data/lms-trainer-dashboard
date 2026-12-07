"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useAppSelector } from "@/store/hooks";
import SubmissionReview from "@/features/workspace/SubmissionReview";
import { REPORTS_RESTORE_FLAG } from "./reportsState";

/**
 * Reports -> Quiz -> Review, as a dedicated page. The data fetching, grading display and evaluation save all live in
 * SubmissionReview (layout="page"); this wrapper only adds navigation. Authorization is enforced by the backend on
 * GET /assessment-submissions/:id (trainer batch scope), so a direct URL cannot bypass it: an unauthorised or unknown
 * id renders the review's error state.
 */
export default function QuizReviewPage({ submissionId }: { submissionId: string }) {
  const router = useRouter();
  // Opened from Quizzes -> Submissions (?from=quizzes): go back there; from Reports (default): restore the Reports tab.
  const fromQuizzes = useSearchParams().get("from") === "quizzes";
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);

  // Returning to Reports restores the tab, filters, search and page that were active when Review was opened.
  const backToReports = () => {
    if (fromQuizzes) {
      // Back to the Submissions tab with its filters (they are in that page's URL); a fresh tab has no history to go back to.
      if (typeof window !== "undefined" && window.history.length > 1) router.back();
      else router.push("/trainer/quizzes?tab=submissions");
      return;
    }
    try {
      sessionStorage.setItem(REPORTS_RESTORE_FLAG, "1");
    } catch {
      /* storage unavailable: Reports simply opens with its defaults */
    }
    router.push("/trainer/reports");
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div>
        <Link
          href={fromQuizzes ? "/trainer/quizzes?tab=submissions" : "/trainer/reports"}
          onClick={(event) => {
            event.preventDefault();
            backToReports();
          }}
          className="group inline-flex items-center gap-1.5 rounded-[6px] py-0.5 text-[13px] font-medium text-[#8C4438] transition-colors duration-150 hover:text-[#3F1C16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
        >
          <ArrowLeft
            className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:transform-none"
            aria-hidden="true"
          />
          {fromQuizzes ? "Back to submissions" : "Back to reports"}
        </Link>
      </div>
      <SubmissionReview
        key={submissionId}
        layout="page"
        id={submissionId}
        canEvaluate={permissions.includes("assessment:evaluate")}
        onSaved={() => undefined}
        onClose={backToReports}
      />
    </div>
  );
}
