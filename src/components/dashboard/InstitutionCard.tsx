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
    <div className="w-full min-w-0 flex items-center gap-3.5 rounded-2xl border border-slate-300 bg-white p-4 sm:p-5 shadow-md hover:shadow-lg hover:border-orange-400 transition-all">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-[#FF6500]">
        <Building2 className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-slate-600">Your institution</p>
        <p className="truncate text-[15px] font-bold text-slate-900" title={institution.name}>
          {institution.name}
        </p>
        {subtitle && <p className="truncate text-xs text-slate-600">{subtitle}</p>}
      </div>
      {typeof studentCount === "number" && (
        <div className="shrink-0 text-right">
          <p className="text-xs text-slate-600">Your students</p>
          <p className="text-lg font-bold tabular-nums text-slate-900">{studentCount}</p>
        </div>
      )}
    </div>
  );
}

export default InstitutionCard;
