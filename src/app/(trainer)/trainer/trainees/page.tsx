"use client";
import { Suspense } from "react";
import TraineesPage from "@/features/trainees/TraineesPage";

export default function Page() {
  return (
    <Suspense fallback={<div className="h-48 animate-pulse rounded-2xl border border-[#F3E3D9] bg-white" />}>
      <TraineesPage />
    </Suspense>
  );
}
