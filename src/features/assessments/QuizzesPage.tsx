"use client";

import { Suspense } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/layouts/PageHeader";
import { Button } from "@/components/ui/Button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAppSelector } from "@/store/hooks";
import { useUrlParams } from "@/lib/useUrlParams";
import QuizListPanel from "./QuizListPanel";
import { QuizSubmissionsPanel } from "./QuizSubmissionsPanel";

const RESET = {
  institutionId: undefined,
  courseId: undefined,
  batchId: undefined,
  quizId: undefined,
  status: undefined,
  search: undefined,
  page: undefined,
  limit: undefined,
  sortBy: undefined,
  sortOrder: undefined,
};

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
        onValueChange={(next) => url.set({ ...RESET, tab: next === "submissions" ? "submissions" : undefined })}
        className="space-y-4"
      >
        <TabsList aria-label="Quizzes views">
          <TabsTrigger value="quizzes">Quizzes</TabsTrigger>
          <TabsTrigger value="submissions">Submissions</TabsTrigger>
        </TabsList>
        <TabsContent value="quizzes" className="mt-0">
          <QuizListPanel />
        </TabsContent>
        <TabsContent value="submissions" className="mt-0">
          <QuizSubmissionsPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
