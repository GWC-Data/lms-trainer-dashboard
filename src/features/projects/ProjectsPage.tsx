"use client";

import { Suspense, useEffect, useState } from "react";
import { PageHeader } from "@/components/layouts/PageHeader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlParams } from "@/lib/useUrlParams";
import { AssignedProjectsPanel } from "./AssignedProjectsPanel";
import { ProjectSubmissionsPanel } from "./ProjectSubmissionsPanel";

export default function ProjectsPage() {
  return (
    <Suspense fallback={null}>
      <ProjectsTabs />
    </Suspense>
  );
}

function ProjectsTabs() {
  const url = useUrlParams();
  const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null);
  const rawTab = url.get("tab");
  const tab = rawTab === "submissions" || rawTab === "marks" ? "submissions" : "assigned";
  useEffect(() => {
    if (rawTab === "marks") url.set({ tab: "submissions" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawTab]);
  const setTab = (next: string) =>
    url.set({
      tab: next === "submissions" ? "submissions" : undefined,
      institutionId: undefined,
      courseId: undefined,
      batchId: undefined,
      projectAssignmentId: undefined,
      status: undefined,
      q: undefined,
    });
  return (
    <div className="min-w-0 space-y-4 pb-4">
      <PageHeader title="Projects" subtitle="Assign projects to your batches, review submissions and record marks." />
      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList aria-label="Projects views">
          <TabsTrigger value="assigned">Assigned projects</TabsTrigger>
          <TabsTrigger value="submissions">Submissions</TabsTrigger>
          <div ref={setActionsSlot} className="ml-auto flex shrink-0 items-center gap-2 pb-1 pl-2" />
        </TabsList>
        <TabsContent value="assigned" className="mt-0">
          <AssignedProjectsPanel actionsSlot={actionsSlot} />
        </TabsContent>
        <TabsContent value="submissions" className="mt-0">
          <ProjectSubmissionsPanel actionsSlot={actionsSlot} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
