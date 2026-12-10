"use client";

import { useCallback, useEffect, useState } from "react";
import { deduplicatedGet, peekResolvedGet, seedResolvedGet } from "@/services/api/apiClient";
import { apiErrorMessage } from "@/lib/apiErrors";
import { onDataChanged } from "@/lib/dataEvents";

export const LOOKUPS_ENDPOINT = "/trainer/pages/lookups";

export type LookupField = "batches" | "courses" | "institutions" | "modules";

export interface BatchOption {
  id: string;
  name: string;
  code: string | null;
  courseId: string;
  courseName: string;
  courseCode: string | null;
  institutionId: string;
  institutionName: string;
  institutionType: string | null;
  status: string;
  effectiveStatus: string;
  startDate: string | null;
  endDate: string | null;
}

export interface CourseOption {
  id: string;
  name: string;
  code: string | null;
}

export interface InstitutionOption {
  id: string;
  name: string;
  type: string | null;
}

export interface ModuleOption {
  id: string;
  title: string;
  sequence: number;
  batchId: string | null;
  status: string;
  sourceModuleId: string | null;
}

export interface Lookups {
  batches: BatchOption[];
  courses: CourseOption[];
  institutions: InstitutionOption[];
  modules: ModuleOption[];
}

export interface LookupParams {
  courseId?: string;
  batchId?: string;
}

const CACHE_MS = 60_000;

const EMPTY: Lookups = { batches: [], courses: [], institutions: [], modules: [] };

const queryOf = (fields: readonly LookupField[], params: LookupParams) => ({
  field: [...new Set(fields)].sort().join(","),
  ...(params.courseId ? { courseId: params.courseId } : {}),
  ...(params.batchId ? { batchId: params.batchId } : {}),
});

export async function fetchLookups(fields: readonly LookupField[], params: LookupParams = {}): Promise<Lookups> {
  const query = queryOf(fields, params);
  const cached = peekResolvedGet<{ data?: Partial<Lookups> }>(LOOKUPS_ENDPOINT, CACHE_MS, query);
  if (cached) return { ...EMPTY, ...cached.data };
  const startedAt = Date.now();
  const body = await deduplicatedGet<{ data?: Partial<Lookups> }>(LOOKUPS_ENDPOINT, { params: query });
  seedResolvedGet(LOOKUPS_ENDPOINT, body, startedAt, query);
  return { ...EMPTY, ...body.data };
}

export function useLookups(fields: readonly LookupField[], params: LookupParams = {}, enabled = true) {
  const key = JSON.stringify(queryOf(fields, params));
  const [state, setState] = useState<{ key: string; data: Lookups; error: string }>({ key: "", data: EMPTY, error: "" });
  const [tick, setTick] = useState(0);

  useEffect(() => onDataChanged(() => setTick((value) => value + 1)), []);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const query = JSON.parse(key) as { field: string; courseId?: string; batchId?: string };
    fetchLookups(query.field.split(",") as LookupField[], { courseId: query.courseId, batchId: query.batchId })
      .then((data) => {
        if (!cancelled) setState({ key, data, error: "" });
      })
      .catch((cause) => {
        if (!cancelled) setState({ key, data: EMPTY, error: apiErrorMessage(cause, "Unable to load options.") });
      });
    return () => {
      cancelled = true;
    };
  }, [key, enabled, tick]);

  const reload = useCallback(() => setTick((value) => value + 1), []);
  const settled = state.key === key;
  return {
    ...(settled ? state.data : EMPTY),
    loading: enabled && !settled,
    error: settled ? state.error : "",
    reload,
  };
}
