"use client";

import { useEffect, useMemo, useState } from "react";
import { listAll } from "@/features/workspace/api";
import type { Row } from "@/features/workspace/resources";
import { apiErrorMessage } from "@/lib/apiErrors";

export const ALL = "";

/**
 * The trainer's authorised batches (shared 60 s cache with the other trainer pages) driving Institution -> Course ->
 * Batch filters. Every assigned batch counts, ended and completed ones included. A lone institution is selected for the
 * trainer; with several, "All institutions" spans every authorised one. Stale selections fall back to "all".
 */
export function useBatchScope(initial?: { institutionId?: string; courseId?: string; batchId?: string }) {
  const [batches, setBatches] = useState<Row[]>([]);
  const [state, setState] = useState<"loading" | "error" | "ready">("loading");
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  // `initial` restores a selection from the URL; stale ids fall back to "all" below once the batches are known.
  const [institutionId, setInstitutionId] = useState(initial?.institutionId ?? ALL);
  const [courseId, setCourseId] = useState(initial?.courseId ?? ALL);
  const [batchId, setBatchId] = useState(initial?.batchId ?? ALL);

  useEffect(() => {
    let cancelled = false;
    setState("loading");
    listAll("/batches")
      .then((list) => {
        if (cancelled) return;
        setBatches(list);
        setState("ready");
      })
      .catch((cause) => {
        if (cancelled) return;
        setBatches([]);
        setError(apiErrorMessage(cause, "Your assigned batches could not be loaded."));
        setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [tick]);

  const institutions = useMemo(
    () =>
      Array.from(new Map(batches.map((b) => [String(b.institutionId ?? ""), String(b.institutionName ?? "Institution")])))
        .map(([id, name]) => ({ id, name }))
        .filter((i) => i.id)
        .sort((x, y) => x.name.localeCompare(y.name)),
    [batches]
  );
  const effectiveInstitution = institutions.length === 1 ? institutions[0].id : institutions.some((i) => i.id === institutionId) ? institutionId : ALL;

  const inInstitution = useMemo(
    () => (effectiveInstitution ? batches.filter((b) => String(b.institutionId) === effectiveInstitution) : batches),
    [batches, effectiveInstitution]
  );
  const courses = useMemo(
    () =>
      Array.from(new Map(inInstitution.map((b) => [String(b.courseId ?? ""), String(b.courseName ?? "Course")])))
        .map(([id, name]) => ({ id, name }))
        .filter((c) => c.id)
        .sort((x, y) => x.name.localeCompare(y.name)),
    [inInstitution]
  );
  const effectiveCourse = courses.some((c) => c.id === courseId) ? courseId : ALL;
  const scopedBatches = useMemo(
    () =>
      inInstitution
        .filter((b) => !effectiveCourse || String(b.courseId) === effectiveCourse)
        .map((b) => ({
          value: String(b.id),
          label: String(b.name ?? b.batchName ?? "Batch"),
          inst: String(b.institutionName ?? ""),
        }))
        .sort((x, y) => x.label.localeCompare(y.label)),
    [inInstitution, effectiveCourse]
  );
  const effectiveBatch = scopedBatches.some((b) => b.value === batchId) ? batchId : ALL;

  return {
    state,
    error,
    retry: () => setTick((n) => n + 1),
    institutions,
    courses,
    scopedBatches,
    effectiveInstitution,
    effectiveCourse,
    effectiveBatch,
    setInstitutionId: (v: string) => {
      setInstitutionId(v);
      setCourseId(ALL);
      setBatchId(ALL);
    },
    setCourseId: (v: string) => {
      setCourseId(v);
      setBatchId(ALL);
    },
    setBatchId,
    clear: () => {
      setInstitutionId(ALL);
      setCourseId(ALL);
      setBatchId(ALL);
    },
  };
}
