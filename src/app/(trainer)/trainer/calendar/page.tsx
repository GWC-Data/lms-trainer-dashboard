"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarWorkspace } from "@/features/calendar/CalendarWorkspace";

function CalendarRoute() {
  return <CalendarWorkspace initialDate={useSearchParams().get("date") ?? undefined} />;
}

export default function TrainerCalendarPage() {
  return (
    <Suspense fallback={null}>
      <CalendarRoute />
    </Suspense>
  );
}
