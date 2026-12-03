"use client";

import type { ComponentType } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/utils";

export interface ReportKpiItem {
  label: string;
  value: string | number;
  icon: ComponentType<{ className?: string }>;
  iconClass: string;
}

export function ReportKpiStrip({
  items,
  loading,
  compact = false,
  className,
}: {
  items: ReportKpiItem[];
  loading: boolean;
  compact?: boolean;
  className?: string;
}) {
  if (!loading && items.length === 0) return null;

  const colsClass =
    items.length === 4
      ? "sm:grid-cols-2 xl:grid-cols-4"
      : items.length === 3
      ? "sm:grid-cols-3"
      : items.length === 2
      ? "sm:grid-cols-2"
      : "sm:grid-cols-1";

  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-3",
        compact && "border-b border-[#E5E7EB] bg-[#F8FAFC] p-3",
        colsClass,
        className
      )}
    >
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.label}
            className={cn(
              "flex items-center justify-between gap-3 rounded-[8px] border border-[#E5E7EB] bg-white",
              compact ? "min-h-[64px] px-3.5 py-2.5" : "min-h-[76px] px-4 py-3.5"
            )}
          >
            <div className="min-w-0">
              <p className="truncate text-[12px] font-medium leading-4 text-[#64748B]">
                {item.label}
              </p>
              {loading ? (
                <Skeleton className={cn("mt-1.5 w-14 rounded-[6px]", compact ? "h-[22px]" : "h-[26px]")} />
              ) : (
                <p
                  className={cn(
                    "mt-1 font-semibold tabular-nums text-[#142B49]",
                    compact ? "text-[20px] leading-[24px]" : "text-[22px] leading-[28px]"
                  )}
                >
                  {item.value}
                </p>
              )}
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-[#F8FAFC]">
              <Icon className={cn("h-4 w-4 stroke-[1.8]", item.iconClass)} aria-hidden="true" />
            </span>
          </div>
        );
      })}
    </div>
  );
}
