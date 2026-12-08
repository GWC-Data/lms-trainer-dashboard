import { apiClient } from "@/services/api/apiClient";

export interface HierarchyBatch {
  id: string;
  code: string;
  name: string;
  status: string;
  startDate: string;
  endDate: string;
  enrolled: number;
}

export interface HierarchyCourse {
  id: string;
  code: string;
  name: string;
  trainees: number;
  batches: HierarchyBatch[];
}

export interface HierarchyBranch {
  institution: { id: string; code: string; name: string; district: string | null };
  kind: "ORGANIZATION" | "INDEPENDENT";
  organizations: Array<{ id: string; name: string; type: string }>;
  categories: Array<{ code: string; name: string }>;
  courses: HierarchyCourse[];
  totals: { courses: number; batches: number; trainees: number };
}

export interface MyHierarchy {
  branches: HierarchyBranch[];
}

export async function getMyHierarchy(signal?: AbortSignal): Promise<MyHierarchy> {
  const response = await apiClient.get<{ data: MyHierarchy }>("/hierarchy/mine", { signal });
  return response.data.data;
}
