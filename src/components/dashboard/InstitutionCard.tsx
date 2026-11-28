"use client";

import React from "react";
import { Building2 } from "lucide-react";
import { useAppSelector } from "@/store/hooks";

interface AssignedInstitution {
  id: string;
  name: string;
  code?: string;
  type?: string;
  typeName?: string | null;
}

interface InstitutionCardProps {
  studentCount?: number;
}

/**
 * The college this trainer is assigned to, and how many of its students the
 * trainer teaches. The institution comes from `/auth/me`; the student count is
 * already scoped by the server, so this card only presents the two figures.
 */
export function InstitutionCard({ studentCount }: InstitutionCardProps) {
  // Already loaded by the session restore (/auth/me): no second request.
  const institution = useAppSelector((state) => state.auth.user?.institutions?.[0]) ?? null;

  if (!institution) return null;

  const category = institution.typeName ?? null;
  const subtitle = [category, institution.code].filter(Boolean).join(" · ");

  return (
    <div className="w-full min-w-0 flex items-center gap-3.5 rounded-2xl border border-[#F2DED2] bg-white p-4 sm:p-5 shadow-[0_2px_10px_rgba(23,43,69,0.05)]">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF1E8] text-[#F36B16]">
        <Building2 className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-[#64748B]">Your institution</p>
        <p className="truncate text-[15px] font-semibold text-[#172B45]" title={institution.name}>
          {institution.name}
        </p>
        {subtitle && <p className="truncate text-xs text-[#64748B]">{subtitle}</p>}
      </div>
      {typeof studentCount === "number" && (
        <div className="shrink-0 text-right">
          <p className="text-xs text-[#8C7A70]">Your students</p>
          <p className="text-lg font-bold tabular-nums text-[#2E1F18]">{studentCount}</p>
        </div>
      )}
    </div>
  );
}

export default InstitutionCard;
