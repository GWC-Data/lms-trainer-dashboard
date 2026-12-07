"use client";

import { useMemo } from "react";
import { AlertTriangle } from "lucide-react";
import { FormField } from "@/components/forms/FormField";
import { MultiSelect, type MultiSelectOption } from "@/components/ui/MultiSelect";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { cleanDisplayString } from "@/lib/utils";
import type { BatchFilterItem, CourseFilterItem } from "@/services/types/trainerCourses.types";
import { batchEligibility } from "./calendarUi";

export interface ScopeValue {
  /** Selected institutions (empty = every institution). */
  institutionIds: string[];
  courseId: string;
  batchIds: string[];
}

export const institutionKey = (b: BatchFilterItem) => b.institutionId || b.institutionName || "";
const batchLabel = (b: BatchFilterItem) => cleanDisplayString(b.batchName || b.name || "Batch");
const institutionLabel = (b: BatchFilterItem) => cleanDisplayString(b.institutionName || "Institution");

/** Default selection: a lone institution, and then a lone course, are chosen for the trainer. */
export const defaultScope = (batches: BatchFilterItem[]): ScopeValue => {
  const institutions = [...new Set(batches.map(institutionKey).filter(Boolean))];
  const institutionIds = institutions.length === 1 ? institutions : [];
  const inScope = institutionIds.length ? batches.filter((b) => institutionIds.includes(institutionKey(b))) : batches;
  const courses = [...new Set(inScope.map((b) => String(b.courseId ?? "")).filter(Boolean))];
  return { institutionIds, courseId: courses.length === 1 ? courses[0] : "", batchIds: [] };
};

/**
 * Academic scope: Institutions (multi) -> Course (single) -> Batches (multi, grouped by institution).
 * Every batch assigned to the trainer is listed; those that can't take a session on the chosen date are disabled with
 * the reason, so the lists are never mysteriously empty. The backend re-checks eligibility on submit.
 */
export function SessionScopePicker({
  courses,
  batches,
  value,
  sessionDate,
  onChange,
  errors,
  lockedBatchIds,
  lockedLabel = "Attendance already taken",
}: {
  courses: CourseFilterItem[];
  batches: BatchFilterItem[];
  value: ScopeValue;
  sessionDate: string;
  onChange: (next: ScopeValue) => void;
  errors?: { courseId?: string; batchIds?: string };
  lockedBatchIds?: ReadonlySet<string>;
  lockedLabel?: string;
}) {
  const eligibility = useMemo(
    () => new Map(batches.map((b) => [b.id, batchEligibility(b, sessionDate)])),
    [batches, sessionDate]
  );

  const institutionOptions: MultiSelectOption[] = useMemo(() => {
    const seen = new Map<string, string>();
    for (const b of batches) {
      const key = institutionKey(b);
      if (key && !seen.has(key)) seen.set(key, institutionLabel(b));
    }
    return [...seen.entries()].map(([v, label]) => ({ value: v, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [batches]);

  const inInstitutions = useMemo(
    () => (value.institutionIds.length ? batches.filter((b) => value.institutionIds.includes(institutionKey(b))) : batches),
    [batches, value.institutionIds]
  );

  const courseOptions = useMemo(() => {
    const open = new Map<string, number>();
    for (const b of inInstitutions) {
      const id = String(b.courseId ?? "");
      if (id) open.set(id, (open.get(id) ?? 0) + (eligibility.get(b.id)?.ok ? 1 : 0));
    }
    return courses
      .filter((c) => open.has(c.id))
      .map((c) => {
        const name = cleanDisplayString(c.courseName || c.name || "Course");
        return { value: c.id, label: open.get(c.id) ? name : `${name} (no open batches)` };
      })
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [courses, inInstitutions, eligibility]);

  const courseBatches = useMemo(
    () => (value.courseId ? inInstitutions.filter((b) => String(b.courseId ?? "") === value.courseId) : []),
    [inInstitutions, value.courseId]
  );

  const hasLockedBatches = Boolean(lockedBatchIds && lockedBatchIds.size > 0);
  const preservedLockedBatchIds = useMemo(
    () => (hasLockedBatches ? value.batchIds.filter((id) => lockedBatchIds?.has(id)) : []),
    [hasLockedBatches, value.batchIds, lockedBatchIds]
  );

  const batchOptions: MultiSelectOption[] = useMemo(
    () =>
      courseBatches
        .map((b) => {
          const e = eligibility.get(b.id);
          const isLocked = Boolean(lockedBatchIds?.has(b.id));
          return {
            value: b.id,
            label: batchLabel(b),
            group: institutionLabel(b),
            disabled: isLocked || !e?.ok,
            description: isLocked ? lockedLabel : e?.ok ? undefined : `Unavailable: ${e?.reason}`,
          };
        })
        .sort((a, b) => a.group.localeCompare(b.group) || a.label.localeCompare(b.label)),
    [courseBatches, eligibility, lockedBatchIds, lockedLabel]
  );

  const eligibleCount = batchOptions.filter((o) => !o.disabled).length;
  const blocked = batchOptions.filter((o) => o.disabled && !lockedBatchIds?.has(o.value));
  const selected = useMemo(() => batchOptions.filter((o) => value.batchIds.includes(o.value)), [batchOptions, value.batchIds]);
  const selectedInstitutions = new Set(selected.map((o) => o.group)).size;
  const breakdown = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const o of selected) map.set(o.group!, [...(map.get(o.group!) ?? []), o.label]);
    return [...map.entries()];
  }, [selected]);

  return (
    <div className="space-y-3.5">
      <FormField id="scope-institutions" label="Institutions">
        {(p) => (
          <MultiSelect
            id={p.id}
            describedBy={p.describedBy}
            className="h-[38px]"
            disabled={institutionOptions.length === 0}
            values={value.institutionIds}
            options={institutionOptions}
            placeholder={institutionOptions.length ? "All institutions" : "No institutions assigned"}
            searchPlaceholder="Search institutions..."
            allLabel="All institutions"
            summary={(sel) => (sel.length === 1 ? sel[0].label : `${sel.length} institutions`)}
            onChange={(institutionIds) => {
              const lockedInstKeys = hasLockedBatches
                ? batches.filter((b) => lockedBatchIds?.has(b.id)).map(institutionKey).filter(Boolean)
                : [];
              const nextInstitutionIds =
                institutionIds.length > 0
                  ? Array.from(new Set([...institutionIds, ...lockedInstKeys]))
                  : institutionIds;
              const nextIn = nextInstitutionIds.length
                ? batches.filter((b) => nextInstitutionIds.includes(institutionKey(b)))
                : batches;
              const courseId =
                value.courseId && nextIn.some((b) => String(b.courseId ?? "") === value.courseId) ? value.courseId : "";
              const allowed = new Set(
                (courseId ? nextIn.filter((b) => String(b.courseId ?? "") === courseId) : []).map((b) => b.id)
              );
              const nextBatches = Array.from(
                new Set([...preservedLockedBatchIds, ...value.batchIds.filter((id) => allowed.has(id))])
              );
              onChange({ institutionIds: nextInstitutionIds, courseId, batchIds: nextBatches });
            }}
          />
        )}
      </FormField>

      <FormField id="scope-course" label="Course" required error={errors?.courseId}>
        {(p) => (
          <SearchableSelect
            id={p.id}
            describedBy={p.describedBy}
            invalid={p.invalid}
            className="h-[38px]"
            disabled={courseOptions.length === 0 || hasLockedBatches}
            value={value.courseId}
            options={courseOptions}
            placeholder={courseOptions.length ? "Select a course" : "No courses assigned"}
            searchPlaceholder="Search courses..."
            onValueChange={(courseId) => onChange({ ...value, courseId, batchIds: [] })}
          />
        )}
      </FormField>

      <FormField id="scope-batches" label="Batches" required error={errors?.batchIds}>
        {(p) => (
          <MultiSelect
            id={p.id}
            describedBy={p.describedBy}
            invalid={p.invalid}
            className="h-[38px]"
            disabled={!value.courseId || batchOptions.length === 0}
            values={value.batchIds}
            options={batchOptions}
            placeholder={value.courseId ? "Select batches" : "Choose a course first"}
            searchPlaceholder="Search batches or institutions..."
            allLabel="All available batches"
            emptyText="No batches."
            summary={(sel) => (sel.length === 1 ? `${sel[0].group} · ${sel[0].label}` : `${sel.length} batches`)}
            onChange={(batchIds) =>
              onChange({ ...value, batchIds: Array.from(new Set([...preservedLockedBatchIds, ...batchIds])) })
            }
          />
        )}
      </FormField>

      {value.courseId && (
        <div className="space-y-2" aria-live="polite">
          {selected.length > 0 ? (
            <div className="form-reveal rounded-[6px] bg-[#F8FAFC] px-3 py-2.5">
              <p className="text-[13px] font-medium tabular-nums text-[#142B49]">
                {selectedInstitutions} {selectedInstitutions === 1 ? "institution" : "institutions"} · {selected.length}{" "}
                {selected.length === 1 ? "batch" : "batches"} selected
              </p>
              <ul className="mt-1.5 space-y-0.5 text-[12.5px] leading-5 text-[#64748B]">
                {breakdown.map(([institution, names]) => (
                  <li key={institution} className="break-words">
                    <span className="font-medium text-[#142B49]">{institution}:</span> {names.join(", ")}
                  </li>
                ))}
              </ul>
            </div>
          ) : eligibleCount > 0 ? (
            <p className="form-reveal text-[13px] text-[#64748B]">
              {eligibleCount} {eligibleCount === 1 ? "batch is" : "batches are"} open for scheduling.
            </p>
          ) : null}

          {blocked.length > 0 && (
            <div
              role={eligibleCount === 0 ? "alert" : "note"}
              className="form-reveal flex gap-2.5 rounded-[6px] border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2.5 text-[13px] text-[#92400E]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-medium">
                  {eligibleCount === 0
                    ? "Session creation is unavailable: no batch here can receive a new session."
                    : `${blocked.length} ${blocked.length === 1 ? "batch is" : "batches are"} unavailable for this date.`}
                </p>
                <ul className="mt-1.5 divide-y divide-[#FDE68A]/70">
                  {blocked.map((o) => (
                    <li key={o.value} className="break-words py-1.5 first:pt-0 last:pb-0 text-[12.5px] leading-5">
                      <span className="font-medium">
                        {o.group} · {o.label}
                      </span>
                      <span className="block text-[#92400E]/90">{o.description?.replace("Unavailable: ", "")}</span>
                    </li>
                  ))}
                </ul>
                {eligibleCount === 0 && (
                  <p className="mt-1.5 text-[12.5px] leading-5">
                    Pick another date, or ask an administrator to extend the batch.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
