"use client";

import { useCallback, useMemo, useState } from "react";
import { useLookups } from "@/hooks/useLookups";

export const ALL = "";

export interface ScopeBatch {
  id: string;
  name: string;
  courseId: string;
  courseName: string;
  institutionId: string;
  institutionName: string;
}

export interface ScopeSelection {
  institutionId?: string;
  courseId?: string;
  batchId?: string;
}

export interface ScopeStatus {
  loading: boolean;
  error: string;
  retry: () => void;
}

const named = (pairs: [string, string][]) =>
  Array.from(new Map(pairs.filter(([id]) => id)))
    .map(([id, name]) => ({ id, name }))
    .sort((x, y) => x.name.localeCompare(y.name));

export function useScopeOptions(
  batches: readonly ScopeBatch[],
  selection: ScopeSelection,
  select: (values: Record<string, string>) => void,
  status: ScopeStatus
) {
  const institutions = useMemo(
    () => named(batches.map((b) => [b.institutionId, b.institutionName || "Institution"])),
    [batches]
  );
  const pickedInstitution = selection.institutionId ?? ALL;
  const effectiveInstitution =
    institutions.length === 1 ? institutions[0].id : institutions.some((i) => i.id === pickedInstitution) ? pickedInstitution : ALL;

  const inInstitution = useMemo(
    () => (effectiveInstitution ? batches.filter((b) => b.institutionId === effectiveInstitution) : batches),
    [batches, effectiveInstitution]
  );
  const courses = useMemo(() => named(inInstitution.map((b) => [b.courseId, b.courseName || "Course"])), [inInstitution]);
  const pickedCourse = selection.courseId ?? ALL;
  const effectiveCourse = courses.some((c) => c.id === pickedCourse) ? pickedCourse : ALL;

  const scopedBatches = useMemo(
    () =>
      inInstitution
        .filter((b) => !effectiveCourse || b.courseId === effectiveCourse)
        .map((b) => ({ value: b.id, label: b.name || "Batch", inst: b.institutionName ?? "" }))
        .sort((x, y) => x.label.localeCompare(y.label)),
    [inInstitution, effectiveCourse]
  );
  const pickedBatch = selection.batchId ?? ALL;
  const effectiveBatch = scopedBatches.some((b) => b.value === pickedBatch) ? pickedBatch : ALL;

  return {
    state: (status.loading ? "loading" : status.error ? "error" : "ready") as "loading" | "error" | "ready",
    error: status.error,
    retry: status.retry,
    institutions,
    courses,
    scopedBatches,
    effectiveInstitution,
    effectiveCourse,
    effectiveBatch,
    setInstitutionId: (value: string) => select({ institutionId: value, courseId: ALL, batchId: ALL }),
    setCourseId: (value: string) => select({ courseId: value, batchId: ALL }),
    setBatchId: (value: string) => select({ batchId: value }),
    clear: () => select({ institutionId: ALL, courseId: ALL, batchId: ALL }),
  };
}

export type BatchScope = ReturnType<typeof useScopeOptions>;

export function useBatchScope(initial?: ScopeSelection): BatchScope {
  const lookups = useLookups(["batches"]);
  const [selection, setSelection] = useState<ScopeSelection>(() => ({ ...initial }));
  const select = useCallback((values: Record<string, string>) => setSelection((current) => ({ ...current, ...values })), []);
  return useScopeOptions(lookups.batches, selection, select, {
    loading: lookups.loading,
    error: lookups.error,
    retry: lookups.reload,
  });
}
