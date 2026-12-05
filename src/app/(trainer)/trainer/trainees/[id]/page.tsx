"use client";
import { useParams } from "next/navigation";
import TraineeProfile from "@/features/trainees/TraineeProfile";

export default function Page() {
  return <TraineeProfile id={String(useParams<{ id: string }>().id)} />;
}
