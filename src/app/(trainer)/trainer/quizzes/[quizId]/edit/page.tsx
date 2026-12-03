"use client";

import { useParams } from "next/navigation";
import { QuizEditPage } from "@/features/assessments/QuizFormPage";

export default function Page() {
  const { quizId } = useParams<{ quizId: string }>();
  return <QuizEditPage quizId={String(quizId)} />;
}
