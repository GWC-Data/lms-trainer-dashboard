"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ModuleCreatePage } from "@/features/academic/ModuleFormPage";

function CreateRoute() {
  const params = useSearchParams();
  return (
    <ModuleCreatePage
      institutionId={params.get("institutionId") ?? undefined}
      courseId={params.get("courseId") ?? undefined}
      batchId={params.get("batchId") ?? undefined}
    />
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <CreateRoute />
    </Suspense>
  );
}
