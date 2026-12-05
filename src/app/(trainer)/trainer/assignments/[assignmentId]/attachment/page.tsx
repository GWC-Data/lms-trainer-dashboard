"use client";

import { useParams } from "next/navigation";
import AssignmentAttachmentPage from "@/features/assignments/AssignmentAttachmentPage";

export default function Page() {
  const { assignmentId } = useParams<{ assignmentId: string }>();
  return <AssignmentAttachmentPage assignmentId={String(assignmentId)} />;
}
