"use client";
import { Suspense } from "react";
import { useParams } from "next/navigation";
import ModuleDetailPage from "@/features/academic/ModuleDetailPage";

export default function Page() {
  const moduleId = String(useParams<{ moduleId: string }>().moduleId);
  return (
    <Suspense fallback={null}>
      <ModuleDetailPage moduleId={moduleId} />
    </Suspense>
  );
}
