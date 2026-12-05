"use client";
import { useParams } from "next/navigation";
import { AssignmentEditPage } from "@/features/assignments/AssignmentFormPage";

export default function Page() {
  const { assignmentId } = useParams<{ assignmentId: string }>();
  return <AssignmentEditPage assignmentId={String(assignmentId)} />;
}
