"use client";
import { Suspense } from "react";
import TraineesPage from "@/features/trainees/TraineesPage";

export default function Page() {
  return (
    <Suspense fallback={<div className="h-48 animate-pulse rounded-[8px] border border-[#E5E7EB] bg-white" />}>
      <TraineesPage />
    </Suspense>
  );
}
