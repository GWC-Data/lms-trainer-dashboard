import React from "react";
import { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/Card";

interface StatCardProps {
  label: string;
  value: number;
  icon: LucideIcon;
  chipBg: string;
}

export function StatCard({
  label,
  value,
  icon: Icon,
  chipBg,
}: StatCardProps) {
  return (
    <Card className="h-full w-full min-w-0 max-w-full box-border group relative overflow-hidden rounded-2xl border border-[#F2DED2] bg-white p-5 shadow-[0_2px_10px_rgba(23,43,69,0.05)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-xs font-semibold text-[#64748B] truncate">
            {label}
          </p>
          <p className="text-[28px] font-bold text-[#172B45] tracking-tight leading-tight tabular-nums">
            {value}
          </p>
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${chipBg} transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none`}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </Card>
  );
}
