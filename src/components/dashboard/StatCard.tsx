import React from "react";
import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: number;
  icon: LucideIcon;
  iconColor: string;
  iconBg?: string;
}

export function StatCard({
  label,
  value,
  icon: Icon,
  iconColor,
  iconBg = "border-[#E5E7EB] bg-[#F8FAFC]",
}: StatCardProps) {
  return (
    <div className="flex h-full min-h-[82px] w-full min-w-0 items-center rounded-[8px] border border-[#E5E7EB] bg-white p-4 transition-colors hover:border-[#CBD5E1]">
      <div className="flex w-full items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12.5px] font-medium leading-4 text-[#64748B]">
            {label}
          </p>
          <p className="mt-1.5 text-[26px] font-semibold leading-8 tracking-tight text-[#142B49] tabular-nums">
            {value}
          </p>
        </div>
        <span
          aria-hidden="true"
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border",
            iconBg
          )}
        >
          <Icon className={cn("h-5 w-5 stroke-[1.75]", iconColor)} />
        </span>
      </div>
    </div>
  );
}
