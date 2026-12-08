"use client";
import { useParams } from "next/navigation";
import { SessionEditPage } from "@/features/calendar/SessionFormPage";

export default function Page() {
  const { sessionId } = useParams<{ sessionId: string }>();
  return <SessionEditPage sessionId={String(sessionId)} />;
}
