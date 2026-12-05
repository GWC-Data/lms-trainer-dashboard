import { apiClient } from "@/services/api/apiClient";

/**
 * GET /hierarchy/mine (backend: modules/hierarchy/hierarchy.mine.ts)
 * The signed-in trainer's own organisational placement, derived server-side from their current batch assignments.
 */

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
  /** ORGANIZATION: sits under an organisation (e.g. a government body). INDEPENDENT: no organisation above it. */
  kind: "ORGANIZATION" | "INDEPENDENT";
  /** Ancestor organisations, root first. Empty for an independent institution. */
  organizations: Array<{ id: string; name: string; type: string }>;
  /** Category chain, root first. */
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
