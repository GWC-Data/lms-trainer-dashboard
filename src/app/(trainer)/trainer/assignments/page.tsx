"use client";
import { notFound } from "next/navigation";
// import AssessmentsPage from "@/features/assessments/AssessmentsPage";

/**
 * Assignments module is temporarily disabled. Visiting /trainer/assignments renders the standard
 * "not found" view, and AssessmentsPage is never mounted, so no assignment requests are made.
 *
 * To re-enable: delete the notFound() call and the default export below, then restore the
 * original implementation:
 *
 *   import AssessmentsPage from "@/features/assessments/AssessmentsPage";
 *   export default function Page() {
 *     return <AssessmentsPage kind="ASSIGNMENT" />;
 *   }
 */
export default function Page() {
  notFound();
}

// export default function Page() {
//   return <AssessmentsPage kind="ASSIGNMENT" />;
// }
