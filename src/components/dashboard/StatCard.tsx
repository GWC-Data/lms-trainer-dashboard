import React from "react";
import { LucideIcon } from "lucide-react";

interface StatCardProps {
  label: string;
  value: number;
  icon: LucideIcon;
  iconColor: string;
}

export function StatCard({
  label,
  value,
  icon: Icon,
  iconColor,
}: StatCardProps) {
  return (
    <div className="flex h-full min-h-[68px] w-full min-w-0 max-w-full box-border items-center rounded-[8px] border border-[#E5E7EB] bg-white px-3.5 py-3">
      <div className="flex w-full items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12px] font-medium leading-4 text-[#64748B]">
            {label}
          </p>
          <p className="mt-0.5 text-[24px] font-semibold leading-7 tracking-tight text-[#142B49] tabular-nums">
            {value}
          </p>
        </div>
        <Icon className={`h-5 w-5 shrink-0 stroke-[1.75] ${iconColor}`} aria-hidden="true" />
      </div>
    </div>
  );
}
