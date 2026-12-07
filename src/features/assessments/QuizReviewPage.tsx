"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useAppSelector } from "@/store/hooks";
import SubmissionReview from "@/features/workspace/SubmissionReview";

const SUBMISSIONS_TAB = "/trainer/quizzes?tab=submissions";

/**
 * Quizzes -> Submissions -> attempt review, as a dedicated page (/trainer/quizzes/submissions/[submissionId]). The data
 * fetching, grading display and evaluation save all live in SubmissionReview (layout="page"); this wrapper only adds
 * navigation. Authorization is enforced by the backend on GET /assessment-submissions/:id (trainer batch scope), so a
 * direct URL cannot bypass it: an unauthorised or unknown id renders the review's error state.
 */
export default function QuizReviewPage({ submissionId }: { submissionId: string }) {
  const router = useRouter();
  const permissions = useAppSelector((state) => state.auth.user?.permissions ?? []);
  // Opened from a quiz's detail page (?from=quiz): Back returns to that quiz. Otherwise it returns to the Submissions tab.
  const [quizId, setQuizId] = useState("");
  const fromQuiz = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("from") === "quiz";
  const quizHref = quizId ? `/trainer/quizzes/${encodeURIComponent(quizId)}` : "";

  // The Submissions tab keeps its filters in its URL, so going back restores them; a fresh tab has no history to go back to.
  const backToSubmissions = () => {
    if (typeof window !== "undefined" && window.history.length > 1) router.back();
    else router.push(fromQuiz && quizHref ? quizHref : SUBMISSIONS_TAB);
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div>
        <Link
          href={fromQuiz && quizHref ? quizHref : SUBMISSIONS_TAB}
          onClick={(event) => {
            event.preventDefault();
            backToSubmissions();
          }}
          className="group inline-flex items-center gap-1.5 rounded-[6px] py-0.5 text-[13px] font-medium text-[#8C4438] transition-colors duration-150 hover:text-[#3F1C16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
        >
          <ArrowLeft
            className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:transform-none"
            aria-hidden="true"
          />
          {fromQuiz && quizHref ? "Back to quiz" : "Back to submissions"}
        </Link>
      </div>
      <SubmissionReview
        key={submissionId}
        layout="page"
        onLoaded={(info) => setQuizId(info.assessmentId)}
        id={submissionId}
        canEvaluate={permissions.includes("assessment:evaluate")}
        onSaved={() => undefined}
        onClose={backToSubmissions}
      />
    </div>
  );
}
