import React from "react";
import { ServerOff, FileCode } from "lucide-react";
import { Badge } from "@/components/ui/Badge";

interface ApiUnavailableStateProps {
  endpoint?: string;
  featureName?: string;
  details?: string;
}

export function ApiUnavailableState({
  endpoint,
  featureName = "Feature",
  details = "This endpoint is actively in development by the backend team and has not yet been deployed.",
}: ApiUnavailableStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[8px] border border-amber-200 bg-amber-50/60 p-10 text-center dark:border-amber-900/50 dark:bg-amber-950/20">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-700 mb-3 dark:bg-amber-900/40 dark:text-amber-300">
        <ServerOff className="h-7 w-7" />
      </div>
      <div className="flex items-center gap-2 mb-1">
        <h3 className="text-base font-semibold text-amber-900 dark:text-amber-200">
          Backend Endpoint Unavailable
        </h3>
        <Badge variant="warning" className="text-[11px]">
          Pending API
        </Badge>
      </div>
      <p className="max-w-md text-sm text-amber-800/80 dark:text-amber-300/80">
        {featureName} is waiting for backend implementation: {details}
      </p>
      {endpoint && (
        <div className="mt-4 flex items-center gap-2 rounded-md bg-white/80 px-3 py-1.5 font-mono text-xs text-amber-950 shadow-sm border border-amber-200/60 dark:bg-zinc-900 dark:text-amber-200 dark:border-amber-800">
          <FileCode className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
          <span>Expected Route: {endpoint}</span>
        </div>
      )}
    </div>
  );
}
