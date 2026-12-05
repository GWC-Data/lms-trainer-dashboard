"use client";
import { useParams } from "next/navigation";
import ModuleDetailPage from "@/features/academic/ModuleDetailPage";

export default function Page() {
  return <ModuleDetailPage moduleId={String(useParams<{ moduleId: string }>().moduleId)} />;
}
