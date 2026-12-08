"use client";
import { useParams } from "next/navigation";
import QuizDetailPage from "@/features/assessments/QuizDetailPage";

export default function Page() {
  return <QuizDetailPage quizId={String(useParams<{ quizId: string }>().quizId)} />;
}
