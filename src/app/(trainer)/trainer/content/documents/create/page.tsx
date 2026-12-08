"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { MaterialCreatePage } from "@/features/materials/MaterialFormPage";

function CreateRoute() {
  return <MaterialCreatePage institutionId={useSearchParams().get("institutionId") ?? undefined} />;
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <CreateRoute />
    </Suspense>
  );
}
