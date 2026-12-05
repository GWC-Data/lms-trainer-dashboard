"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AssignmentCreatePage } from "@/features/assignments/AssignmentFormPage";

function CreateRoute() {
  return <AssignmentCreatePage defaultBatchId={useSearchParams().get("batchId") ?? undefined} />;
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <CreateRoute />
    </Suspense>
  );
}
