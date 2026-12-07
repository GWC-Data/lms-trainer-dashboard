"use client";
import { useParams } from "next/navigation";
import QuizReviewPage from "@/features/assessments/QuizReviewPage";

export default function Page() {
  return <QuizReviewPage submissionId={String(useParams<{ submissionId: string }>().submissionId)} />;
}
