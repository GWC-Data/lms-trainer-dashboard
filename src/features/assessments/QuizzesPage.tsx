"use client";

import { Suspense } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/layouts/PageHeader";
import { Button } from "@/components/ui/Button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAppSelector } from "@/store/hooks";
import { useUrlParams } from "@/lib/useUrlParams";
import AssessmentsPage from "./AssessmentsPage";
import { QuizSubmissionsPanel } from "./QuizSubmissionsPanel";

/**
 * Trainer Quizzes. Two tabs, like Projects: "Quizzes" (the quiz list) and "Submissions" (every submitted attempt across the
 * trainer's batches). The selected tab and the Submissions filters live in the URL (?tab=submissions&quizId=...), so a
 * refresh, Back from an attempt review, or a shared link lands on the same view.
 */
export default function QuizzesPage() {
  return (
    <Suspense fallback={null}>
      <QuizzesTabs />
    </Suspense>
  );
}

function QuizzesTabs() {
  const router = useRouter();
  const url = useUrlParams();
  const canCreate = useAppSelector((state) => state.auth.user?.permissions ?? []).includes("assessment:create");
  const tab = url.get("tab") === "submissions" ? "submissions" : "quizzes";

  return (
    <div className="space-y-3.5">
      <PageHeader
        title="Quizzes"
        subtitle="Manage and publish quizzes for your batches, and review what trainees submit."
        action={
          canCreate ? (
            <Button onClick={() => router.push("/trainer/quizzes/create")} className="h-[34px] shrink-0 px-3.5 text-[13px] font-medium">
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Create quiz
            </Button>
          ) : (
            <p className="text-helper text-[#64748B]">Your role cannot create quizzes.</p>
          )
        }
      />
      <Tabs
        value={tab}
        onValueChange={(next) =>
          // Switching tabs drops the other tab's filters from the URL.
          url.set(
            next === "submissions"
              ? { tab: "submissions" }
              : { tab: undefined, institutionId: undefined, courseId: undefined, batchId: undefined, quizId: undefined, status: undefined, q: undefined }
          )
        }
        className="space-y-4"
      >
        <TabsList aria-label="Quizzes views">
          <TabsTrigger value="quizzes">Quizzes</TabsTrigger>
          <TabsTrigger value="submissions">Submissions</TabsTrigger>
        </TabsList>
        <TabsContent value="quizzes" className="mt-0">
          <AssessmentsPage
            kind="QUIZ"
            embedded
            // A row (or "…" -> View submissions) opens the Submissions tab already filtered to that quiz.
            onViewSubmissions={(row) =>
              url.set({ tab: "submissions", quizId: String(row.id), institutionId: undefined, courseId: undefined, batchId: undefined, status: undefined, q: undefined })
            }
          />
        </TabsContent>
        <TabsContent value="submissions" className="mt-0">
          <QuizSubmissionsPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
