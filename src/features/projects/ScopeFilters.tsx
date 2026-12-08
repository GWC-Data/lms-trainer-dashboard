"use client";

import { DropdownSelect } from "@/components/ui/Select";
import { ALL, type useBatchScope } from "./useBatchScope";

/**
 * Institution / Course / Batch filter cells for the Projects toolbars. Renders three grid cells (a fragment), so the
 * parent toolbar grid decides the layout; both tabs use it so the filters behave identically.
 */
export function ScopeFilters({ scope }: { scope: ReturnType<typeof useBatchScope> }) {
  const { institutions, courses, scopedBatches, effectiveInstitution, effectiveCourse, effectiveBatch, state } = scope;
  return (
    <>
      <div className="col-span-3 min-w-0 sm:col-span-1 lg:w-[220px] lg:shrink-0 xl:shrink xl:min-w-[150px]">
        {institutions.length > 0 ? (
          <div title={institutions.find((i) => i.id === effectiveInstitution)?.name ?? "All institutions"}>
            <DropdownSelect
              aria-label="Institution filter"
              className="h-11 rounded-[6px] text-[13px]"
              value={effectiveInstitution}
              onValueChange={scope.setInstitutionId}
              placeholder="All institutions"
              options={[{ value: ALL, label: "All institutions" }, ...institutions.map((i) => ({ value: i.id, label: i.name }))]}
            />
          </div>
        ) : (
          <div aria-label="Institution" className="flex h-11 w-full items-center rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-[13px] text-[#64748B]">
            <span className="truncate">{state === "loading" ? "Loading institutions…" : state === "error" ? "Unable to load" : "No institutions assigned"}</span>
          </div>
        )}
      </div>

      <div className="col-span-1 min-w-0 lg:w-[170px] lg:shrink-0 xl:shrink xl:min-w-[130px]">
        <DropdownSelect
          aria-label="Course filter"
          className="h-11 rounded-[6px] text-[13px]"
          value={effectiveCourse}
          onValueChange={scope.setCourseId}
          placeholder="All courses"
          options={[{ value: ALL, label: "All courses" }, ...courses.map((c) => ({ value: c.id, label: c.name }))]}
        />
      </div>

      <div className="col-span-1 min-w-0 lg:w-[170px] lg:shrink-0 xl:shrink xl:min-w-[130px]">
        <DropdownSelect
          aria-label="Batch filter"
          className="h-11 rounded-[6px] text-[13px]"
          value={effectiveBatch}
          onValueChange={scope.setBatchId}
          placeholder="All batches"
          options={[
            { value: ALL, label: "All batches" },
            ...scopedBatches.map((b) => ({ value: b.value, label: effectiveInstitution || !b.inst ? b.label : `${b.label} · ${b.inst}` })),
          ]}
        />
      </div>
    </>
  );
}
