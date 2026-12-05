"use client";
import { useParams } from "next/navigation";
import MaterialDetailPage from "@/features/materials/MaterialDetailPage";

export default function Page() {
  return <MaterialDetailPage materialId={String(useParams<{ materialId: string }>().materialId)} />;
}
