"use client";

import { useParams } from "next/navigation";
import ProjectAssignmentDetailPage from "@/features/projects/ProjectAssignmentDetailPage";

export default function Page() {
  const { assignmentId } = useParams<{ assignmentId: string }>();
  return <ProjectAssignmentDetailPage assignmentId={String(assignmentId)} />;
}
