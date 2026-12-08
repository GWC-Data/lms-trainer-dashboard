"use client";
import { useParams } from "next/navigation";
import { MaterialEditPage } from "@/features/materials/MaterialFormPage";

export default function Page() {
  return <MaterialEditPage materialId={String(useParams<{ materialId: string }>().materialId)} />;
}
