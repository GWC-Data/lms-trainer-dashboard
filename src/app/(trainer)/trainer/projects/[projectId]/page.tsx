"use client";

import { useParams } from "next/navigation";
import ProjectDetailPage from "@/features/projects/ProjectDetailPage";

export default function Page() {
  const { projectId } = useParams<{ projectId: string }>();
  return <ProjectDetailPage projectId={String(projectId)} />;
}
