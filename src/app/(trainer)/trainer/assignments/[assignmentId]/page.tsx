"use client";
import { useParams } from "next/navigation";
import AssignmentDetailPage from "@/features/assignments/AssignmentDetailPage";

export default function Page() {
  const { assignmentId } = useParams<{ assignmentId: string }>();
  return <AssignmentDetailPage key={String(assignmentId)} assignmentId={String(assignmentId)} />;
}
