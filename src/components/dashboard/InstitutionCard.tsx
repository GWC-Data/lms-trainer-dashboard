"use client";

import React, { useEffect, useState } from "react";
import { Building2 } from "lucide-react";
import { apiClient } from "@/services/api/apiClient";

interface AssignedInstitution {
  id: string;
  name: string;
  code?: string;
  type?: string;
}

const CATEGORY_LABELS: Record<string, string> = {
  POLYTECHNIC: "Polytechnic",
  ARTS_AND_SCIENCE: "Arts & Science",
  ENGINEERING: "Engineering College",
  PRIVATE_COLLEGE: "Private College",
  SCHOOL: "School",
  CORPORATE: "Corporate",
  SME: "SME",
  PUBLIC_INSTITUTION: "Public Institution",
};

interface InstitutionCardProps {
  studentCount?: number;
}

/**
 * The college this trainer is assigned to, and how many of its students the
 * trainer teaches. The institution comes from `/auth/me`; the student count is
 * already scoped by the server, so this card only presents the two figures.
 */
export function InstitutionCard({ studentCount }: InstitutionCardProps) {
  const [institution, setInstitution] = useState<AssignedInstitution | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiClient
      .get("/auth/me")
      .then((response) => {
        const list: AssignedInstitution[] = response.data?.data?.institutions ?? [];
        if (!cancelled && list.length > 0) setInstitution(list[0]);
      })
      .catch(() => {
        /* Supplementary card: the dashboard works without it. */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!institution) return null;

  const category = institution.type ? CATEGORY_LABELS[institution.type] ?? institution.type : null;
  const subtitle = [category, institution.code].filter(Boolean).join(" · ");

  return (
    <div className="w-full min-w-0 flex items-center gap-3 rounded-xl sm:rounded-2xl border border-[#F0DED4] bg-white p-3 sm:p-4 shadow-xs">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FBECE7] text-[#DE896A]">
        <Building2 className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8C7A70]">Your institution</p>
        <p className="truncate text-sm font-semibold text-[#2E1F18]" title={institution.name}>
          {institution.name}
        </p>
        {subtitle && <p className="truncate text-xs text-[#8C7A70]">{subtitle}</p>}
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
