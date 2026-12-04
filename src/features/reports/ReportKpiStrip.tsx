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

  // Compact two-column grid on phones (an odd last card spans the row), natural columns from 640px.
  const colsClass =
    items.length === 5
      ? "grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 [&>*:last-child:nth-child(odd)]:col-span-2 sm:[&>*:last-child:nth-child(odd)]:col-span-1"
      : items.length === 4
      ? "grid-cols-2 xl:grid-cols-4"
      : items.length === 3
      ? "grid-cols-2 sm:grid-cols-3 [&>*:last-child:nth-child(odd)]:col-span-2 sm:[&>*:last-child:nth-child(odd)]:col-span-1"
      : items.length === 2
      ? "grid-cols-2"
      : "grid-cols-1";

  return (
    <div
      className={cn(
        "grid gap-2.5 sm:gap-3",
        compact && "border-b border-[#E5E7EB] bg-[#F8FAFC] p-3",
        colsClass,
        className
      )}
    >
      {items.map((item, index) => {
        const Icon = item.icon;
        return (
          <div
            key={item.label}
            style={{ animationDelay: `${index * 40}ms` }}
            className={cn(
              "form-enter flex items-center justify-between gap-2.5 rounded-[8px] border border-[#E5E7EB] bg-white",
              compact ? "min-h-[60px] px-3 py-2.5" : "min-h-[64px] px-3.5 py-2.5 sm:px-4"
            )}
          >
            <div className="min-w-0">
              <p className="text-[13px] font-medium leading-4 text-[#64748B] [overflow-wrap:anywhere]">
                {item.label}
              </p>
              {loading ? (
                <Skeleton className={cn("mt-1.5 w-14 rounded-[6px]", compact ? "h-[22px]" : "h-[26px]")} />
              ) : (
                <p
                  className={cn(
                    "mt-1 font-semibold tabular-nums text-[#142B49]",
                    "text-[20px] leading-[24px]"
                  )}
                >
                  {item.value}
                </p>
              )}
            </div>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] bg-[#F8FAFC] ring-1 ring-[#EEF0F3]">
              <Icon className={cn("h-4 w-4 stroke-[1.8]", item.iconClass)} aria-hidden="true" />
            </span>
          </div>
        );
      })}
    </div>
  );
}
