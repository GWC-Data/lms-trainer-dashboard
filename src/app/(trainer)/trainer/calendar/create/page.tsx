"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { SessionCreatePage } from "@/features/calendar/SessionFormPage";

function CreateRoute() {
  const params = useSearchParams();
  return <SessionCreatePage defaultDate={params.get("date") ?? undefined} defaultTime={params.get("time") ?? undefined} />;
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <CreateRoute />
    </Suspense>
  );
}
