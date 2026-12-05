"use client";

import type { ComponentType } from "react";
import { Skeleton } from "@/components/ui/Skeleton";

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
  /** Extra classes for the strip container. */
  className?: string;
}) {
  if (!loading && items.length === 0) return null;
  const colsClass =
    items.length === 3
      ? "min-[480px]:grid-cols-2 lg:grid-cols-3 [&>:last-child:nth-child(odd)]:min-[480px]:max-lg:col-span-2"
      : items.length === 2
      ? "sm:grid-cols-2"
      : "sm:grid-cols-1";

  return (
    <div className={`grid grid-cols-1 border-b border-[#E5E7EB] bg-[#FDF3F0]/50 ${compact ? "gap-2.5 px-4 py-2.5" : "gap-3.5 p-3.5"} ${colsClass}${className ? ` ${className}` : ""}`}>
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.label}
            className={`flex items-center justify-between gap-4 rounded-[8px] border border-[#E5E7EB] bg-white ${compact ? "min-h-[60px] px-3.5 py-2.5" : "min-h-[78px] p-4"}`}
          >
            <div className="min-w-0">
              <p className="text-[12px] font-medium leading-[16px] text-[#64748B]">{item.label}</p>
              {loading ? (
                <Skeleton className={`mt-1 w-14 ${compact ? "h-[24px]" : "h-[30px]"}`} />
              ) : (
                <p className={`font-semibold text-[#102747] tabular-nums ${compact ? "mt-0.5 text-[22px] leading-[26px]" : "mt-1 text-[26px] leading-[30px]"}`}>
                  {item.value}
                </p>
              )}
            </div>
            <Icon className={`h-[20px] w-[20px] shrink-0 stroke-[1.75] ${item.iconClass}`} aria-hidden="true" />
          </div>
        );
      })}
    </div>
  );
}
