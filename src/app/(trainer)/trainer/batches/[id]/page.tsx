"use client";

import { useParams } from "next/navigation";
import BatchDetailView from "@/features/academic/BatchDetailView";

export default function BatchDetailPage() {
  const id = String(useParams<{ id: string }>().id);
  return <BatchDetailView id={id} />;
}
