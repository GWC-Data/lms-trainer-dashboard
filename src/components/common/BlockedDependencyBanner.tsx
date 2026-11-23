import React from "react";
import { AlertCircle, Lock } from "lucide-react";
import { Badge } from "@/components/ui/Badge";

interface BlockedDependencyBannerProps {
  featureName: string;
  reason: string;
  requiredContract: string;
}

export function BlockedDependencyBanner({
  featureName,
  reason,
  requiredContract,
}: BlockedDependencyBannerProps) {
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-4 shadow-sm dark:border-amber-800 dark:bg-amber-950/30">
      <div className="flex items-start gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-200 text-amber-900 dark:bg-amber-900 dark:text-amber-200">
          <Lock className="h-4 w-4" />
        </div>
        <div className="flex-1 space-y-1">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-sm text-amber-950 dark:text-amber-100">
              {featureName}
            </span>
            <Badge variant="warning" className="text-[10px] uppercase font-bold tracking-wider">
              BLOCKED [PHASE 2 DEPENDENCY]
            </Badge>
          </div>
          <p className="text-xs text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
            {reason}
          </p>
          <div className="mt-2 flex items-center gap-1.5 font-mono text-[11px] text-amber-800 dark:text-amber-300">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>Required Backend Contract: {requiredContract}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
