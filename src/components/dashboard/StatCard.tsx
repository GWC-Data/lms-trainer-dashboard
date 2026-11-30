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
    <Card className="h-full w-full min-w-0 max-w-full box-border group relative overflow-hidden rounded-2xl border border-slate-300 bg-white p-5 shadow-md hover:shadow-lg hover:border-orange-400 transition-all">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-xs font-semibold text-slate-600 truncate">
            {label}
          </p>
          <p className="text-[28px] font-bold text-slate-900 tracking-tight leading-tight tabular-nums">
            {value}
          </p>
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${chipBg}`}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </Card>
  );
}
