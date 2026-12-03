"use client";

import { Suspense } from "react";
import { CoursesPage } from "@/features/academic/CoursesView";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <CoursesPage />
    </Suspense>
  );
}
