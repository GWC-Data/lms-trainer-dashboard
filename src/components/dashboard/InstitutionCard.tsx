"use client";

import React from "react";
import { Building2 } from "lucide-react";
import { DropdownSelect, type DropdownOption } from "@/components/ui/Select";
import { cn } from "@/lib/utils";
import type { DashboardInstitution } from "@/services/types/trainerDashboard.types";
import { ALL_INSTITUTIONS } from "@/store/slices/trainerDashboardSlice";

interface InstitutionCardProps {
  institutions: DashboardInstitution[];
  selectedInstitutionId: string;
  onSelectInstitution: (institutionId: string) => void;
  studentCount: number;
  courseCount: number;
  batchCount: number;
}

/**
 * Institution overview and context selector.
 * Renders a clean single-institution summary when the trainer belongs to one campus,
 * and an instant institution switcher + scoped totals when assigned to multiple institutions.
 */
export function InstitutionCard({
  institutions,
  selectedInstitutionId,
  onSelectInstitution,
  studentCount,
  courseCount,
  batchCount,
}: InstitutionCardProps) {
  if (institutions.length === 0) return null;

  const isMulti = institutions.length > 1;
  const activeInstitution =
    !isMulti
      ? institutions[0]
      : selectedInstitutionId !== ALL_INSTITUTIONS
        ? institutions.find((i) => i.id === selectedInstitutionId) ?? null
        : null;

  const subtitleParts = activeInstitution
    ? [activeInstitution.typeName, activeInstitution.code].filter(Boolean)
    : [];

  const selectOptions: DropdownOption[] = [
    { value: ALL_INSTITUTIONS, label: `All institutions (${institutions.length})` },
    ...institutions.map((inst) => ({
      value: inst.id,
      label: inst.name,
    })),
  ];

  return (
    <section
      aria-label="Institution context"
      className="flex w-full min-w-0 flex-col gap-3.5 rounded-[8px] border border-[#E5E7EB] bg-white p-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between"
    >
      {/* Left: Institution identity + multi-institution pills */}
      <div className="flex min-w-0 flex-1 items-start gap-3.5">
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border border-[#F5D0C5] bg-[#FDF3F0] text-[#DE896A]"
        >
          <Building2 className="h-5 w-5 stroke-[1.75]" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[11.5px] font-medium leading-4 text-[#64748B]">
              {activeInstitution
                ? isMulti
                  ? "Selected institution"
                  : "Your institution"
                : "Assigned institutions"}
            </p>
            {activeInstitution && subtitleParts.length > 0 && (
              <span className="inline-flex items-center rounded-[5px] border border-[#E5E7EB] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#64748B]">
                {subtitleParts.join(" · ")}
              </span>
            )}
          </div>

          <h2
            className="mt-0.5 break-words text-[15.5px] font-semibold leading-5 text-[#142B49]"
            title={activeInstitution ? activeInstitution.name : `All ${institutions.length} institutions`}
          >
            {activeInstitution
              ? activeInstitution.name
              : `All ${institutions.length} institutions`}
          </h2>

          {/* Multi-institution quick pills when viewing All or <= 4 campuses */}
          {isMulti && institutions.length <= 4 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSelectInstitution(ALL_INSTITUTIONS)}
                className={cn(
                  "rounded-[5px] border px-2.5 py-0.5 text-[11.5px] font-medium transition-colors cursor-pointer",
                  selectedInstitutionId === ALL_INSTITUTIONS
                    ? "border-[#DE896A] bg-[#FDF3F0] text-[#8C4438]"
                    : "border-[#E5E7EB] bg-[#F8FAFC] text-[#64748B] hover:border-[#CBD5E1] hover:text-[#142B49]"
                )}
              >
                All ({institutions.length})
              </button>
              {institutions.map((inst) => {
                const selected = selectedInstitutionId === inst.id;
                return (
                  <button
                    key={inst.id}
                    type="button"
                    onClick={() => onSelectInstitution(inst.id)}
                    className={cn(
                      "max-w-[260px] truncate rounded-[5px] border px-2.5 py-0.5 text-[11.5px] font-medium transition-colors cursor-pointer",
                      selected
                        ? "border-[#DE896A] bg-[#FDF3F0] text-[#8C4438]"
                        : "border-[#E5E7EB] bg-white text-[#64748B] hover:border-[#CBD5E1] hover:text-[#142B49]"
                    )}
                    title={inst.name}
                  >
                    {inst.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right: Optional Institution Dropdown (when >1) + Cohort Metrics */}
      <div className="flex flex-col gap-3 border-t border-[#F1F5F9] pt-3 sm:flex-row sm:items-center sm:justify-between lg:shrink-0 lg:border-t-0 lg:pt-0 lg:gap-5">
        {isMulti && (
          <div className="w-full sm:w-[240px]">
            <label htmlFor="dash-institution-filter" className="sr-only">
              Filter dashboard by institution
            </label>
            <DropdownSelect
              id="dash-institution-filter"
              value={selectedInstitutionId}
              onValueChange={onSelectInstitution}
              options={selectOptions}
              placeholder="Select institution"
              className="h-9 rounded-[6px] bg-white text-[13px]"
            />
          </div>
        )}

        <div className="flex items-center justify-between gap-4 rounded-[6px] border border-[#E5E7EB]/80 bg-[#F8FAFC] px-3.5 py-2 sm:justify-end">
          <div className="flex items-center gap-3 text-[12px] text-[#64748B] tabular-nums">
            <span>
              <strong className="font-semibold text-[#142B49]">{courseCount}</strong>{" "}
              {courseCount === 1 ? "course" : "courses"}
            </span>
            <span className="text-[#CBD5E1]" aria-hidden="true">
              |
            </span>
            <span>
              <strong className="font-semibold text-[#142B49]">{batchCount}</strong>{" "}
              {batchCount === 1 ? "batch" : "batches"}
            </span>
          </div>

          <div className="flex items-baseline gap-2 border-l border-[#E5E7EB] pl-3.5">
            <span className="text-[12px] font-medium text-[#64748B]">Your students</span>
            <span className="text-[20px] font-semibold leading-6 tabular-nums text-[#142B49]">
              {studentCount}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

export default InstitutionCard;
