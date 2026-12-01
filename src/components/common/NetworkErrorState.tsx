import React from "react";
import { WifiOff, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface NetworkErrorStateProps {
  message?: string;
  onRetry?: () => void;
  isRetrying?: boolean;
}

export function NetworkErrorState({
  message = "Unable to connect to the TeqCertify LMS backend. Please check your internet connection or verify the backend server is running.",
  onRetry,
  isRetrying = false,
}: NetworkErrorStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[8px] border border-rose-200 bg-rose-50/60 p-10 text-center dark:border-rose-900/50 dark:bg-rose-950/20">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-100 text-rose-700 mb-3 dark:bg-rose-900/40 dark:text-rose-300">
        <WifiOff className="h-7 w-7" />
      </div>
      <h3 className="text-base font-semibold text-rose-950 dark:text-rose-200">
        Network Connection Failure
      </h3>
      <p className="mt-1 max-w-md text-sm text-rose-800/80 dark:text-rose-300/80">
        {message}
      </p>
      {onRetry && (
        <div className="mt-5">
          <Button
            onClick={onRetry}
            variant="outline"
            size="sm"
            isLoading={isRetrying}
            className="border-rose-300 text-rose-900 hover:bg-rose-100 dark:border-rose-800 dark:text-rose-200"
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            Retry Connection
          </Button>
        </div>
      )}
    </div>
  );
}
