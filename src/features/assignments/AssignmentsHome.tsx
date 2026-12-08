"use client";

import { Suspense, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/layouts/PageHeader";
import { Button } from "@/components/ui/Button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAppSelector } from "@/store/hooks";
import { useUrlParams } from "@/lib/useUrlParams";
import { AssignmentMarksPanel } from "./AssignmentMarksPanel";
import { AssignmentsListPanel } from "./AssignmentsPage";

/**
 * Trainer Assignments. Two tabs, like Projects: "Assignments" (the list) and "Marks" (every trainee's mark across the
 * trainer's assignments). The selected tab and the Marks filters live in the URL (?tab=marks&assignmentId=...).
 */
export default function AssignmentsHome() {
  return (
    <Suspense fallback={null}>
      <AssignmentsTabs />
    </Suspense>
  );
}

function AssignmentsTabs() {
  const router = useRouter();
  const url = useUrlParams();
  const canCreate = useAppSelector((state) => state.auth.user?.permissions ?? []).includes("assessment:create");
  // The list's batch filter pre-selects the batch on the create form.
  const [batchId, setBatchId] = useState("");
  const tab = url.get("tab") === "marks" ? "marks" : "assignments";
  // Download template / Upload marks render on the tab bar line, only while the Marks tab is open.
  const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null);

  return (
    <div className="space-y-4 pb-4">
      <PageHeader
        title="Assignments"
        subtitle="Create classroom assignments, record marks and download performance reports."
        action={
          canCreate ? (
            <Button
              type="button"
              className="h-9 gap-1.5 rounded-[6px] px-3.5 text-[13px]"
              onClick={() => router.push(`/trainer/assignments/create${batchId ? `?batchId=${encodeURIComponent(batchId)}` : ""}`)}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create assignment
            </Button>
          ) : undefined
        }
      />
      <Tabs
        value={tab}
        onValueChange={(next) =>
          url.set(
            next === "marks"
              ? { tab: "marks" }
              : { tab: undefined, institutionId: undefined, courseId: undefined, batchId: undefined, assignmentId: undefined, status: undefined, q: undefined }
          )
        }
        className="space-y-4"
      >
        <TabsList aria-label="Assignments views">
          <TabsTrigger value="assignments">Assignments</TabsTrigger>
          <TabsTrigger value="marks">Marks</TabsTrigger>
          <div ref={setActionsSlot} className="ml-auto flex shrink-0 items-center gap-2 pb-1 pl-2" />
        </TabsList>
        <TabsContent value="assignments" className="mt-0">
          <AssignmentsListPanel embedded onBatchChange={setBatchId} />
        </TabsContent>
        <TabsContent value="marks" className="mt-0">
          <AssignmentMarksPanel actionsSlot={actionsSlot} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
