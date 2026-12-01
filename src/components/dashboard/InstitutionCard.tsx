"use client";

import React from "react";
import { Building2 } from "lucide-react";
import { useAppSelector } from "@/store/hooks";

interface InstitutionCardProps {
  studentCount?: number;
}

/**
 * The college this trainer is assigned to, and how many of its students the
 * trainer teaches. The institution comes from `/auth/me`; the student count is
 * already scoped by the server, so this card only presents the two figures.
 */
export function InstitutionCard({ studentCount }: InstitutionCardProps) {
  const institution = useAppSelector((state) => state.auth.user?.institutions?.[0]) ?? null;

  if (!institution) return null;

  const category = institution.typeName ?? null;
  const subtitle = [category, institution.code].filter(Boolean).join(" · ");

  return (
    <div className="w-full min-w-0 min-h-[68px] flex flex-col gap-2 rounded-[8px] border border-[#E5E7EB] bg-white px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
      <div className="min-w-0 flex flex-1 items-center gap-3">
        <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[8px] bg-[#FDF3F0] text-[#DE896A]">
          <Building2 className="h-[18px] w-[18px] stroke-[1.75]" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 flex flex-col gap-0.5">
          <p className="text-[11px] font-medium leading-3.5 text-[#64748B]">Your institution</p>
          <p className="truncate text-[14.5px] font-semibold leading-5 text-[#142B49]" title={institution.name}>
            {institution.name}
          </p>
          {subtitle && (
            <p className="truncate text-[12px] font-normal leading-4 text-[#64748B]">{subtitle}</p>
          )}
        </div>
      </div>
      {typeof studentCount === "number" && (
        <div className="shrink-0 flex items-center justify-between gap-3 border-t border-[#F1F5F9] pt-2 sm:flex-col sm:items-end sm:gap-0.5 sm:border-t-0 sm:border-l sm:border-[#E5E7EB] sm:pt-0 sm:pl-4 sm:text-right">
          <p className="text-[11px] font-medium leading-3.5 text-[#64748B]">Your students</p>
          <p className="text-[22px] font-semibold leading-6 tabular-nums text-[#142B49]">{studentCount}</p>
        </div>
      )}
    </div>
  );
}

export default InstitutionCard;
