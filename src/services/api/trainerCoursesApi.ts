import { apiClient, getApiClientToken } from "./apiClient";
import { cleanDisplayString } from "@/lib/utils";
import type { TrainerFiltersData, CourseFilterItem, BatchFilterItem } from "../types/trainerCourses.types";

// Cached per signed-in session: keyed by the in-memory access token, so another user (or a signed-out
// client) can never be served the previous user's courses and batches.
let cachedTrainerFilters: TrainerFiltersData | null = null;
let cachedForToken: string | null = null;
let trainerFiltersInFlight: Promise<TrainerFiltersData> | null = null;

export function clearTrainerFiltersCache(): void {
  cachedTrainerFilters = null;
  cachedForToken = null;
  trainerFiltersInFlight = null;
}

/**
 * Trainer filter lists: GET /courses + GET /batches (all pages).
 * Cached in memory so changing routes/filters never triggers repeated API calls.
 */
export async function getTrainerFiltersApi(
  forceRefresh = false
): Promise<TrainerFiltersData> {
  const token = getApiClientToken();
  if (!token || token !== cachedForToken) clearTrainerFiltersCache();
  if (!forceRefresh && cachedTrainerFilters) {
    return cachedTrainerFilters;
  }
  if (!forceRefresh && trainerFiltersInFlight) {
    return trainerFiltersInFlight;
  }

  // The backend has no combined "filters" endpoint. Trainer scope is enforced
  // server-side on GET /courses and GET /batches, so both lists come from them.
  const fetchAllPages = async (path: string): Promise<any[]> => {
    const rows: any[] = [];
    let page = 1;
    let pages = 1;
    do {
      const res = await apiClient.get<{
        data?: any[];
        pagination?: { totalPages?: number };
      }>(path, { params: { page, limit: 100 } });
      rows.push(...(Array.isArray(res.data?.data) ? res.data.data : []));
      pages = res.data?.pagination?.totalPages ?? 1;
      page += 1;
    } while (page <= pages);
    return rows;
  };

  trainerFiltersInFlight = Promise.all([
    fetchAllPages("/courses"),
    fetchAllPages("/batches"),
  ])
    .then(([courses, batches]) => {
      const rawData = { courses, batches };
      const normalizedCourses: CourseFilterItem[] = (rawData.courses || []).map(
        (c: any) => ({
          id: c.id,
          courseName: cleanDisplayString(c.courseName || c.name),
          name: cleanDisplayString(c.name || c.courseName),
          courseId: c.id,
        })
      );
      const normalizedBatches: BatchFilterItem[] = (rawData.batches || []).map(
        (b: any) => ({
          id: b.id,
          batchName: cleanDisplayString(b.batchName || b.name),
          name: cleanDisplayString(b.name || b.batchName),
          batchId: b.id,
          courseId: b.courseId || null,
          courseName: b.courseName ? cleanDisplayString(b.courseName) : null,
          startDate: b.startDate || null,
        })
      );
      const data: TrainerFiltersData = {
        courses: normalizedCourses,
        batches: normalizedBatches,
      };
      cachedTrainerFilters = data;
      cachedForToken = token;
      trainerFiltersInFlight = null;
      return data;
    })
    .catch((err) => {
      trainerFiltersInFlight = null;
      throw err;
    });

  return trainerFiltersInFlight;
}
