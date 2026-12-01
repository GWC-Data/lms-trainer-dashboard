import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface ServerErrorStateProps {
  statusCode?: number;
  message?: string;
  onRetry?: () => void;
}

export function ServerErrorState({
  statusCode = 500,
  message = "The server encountered an unexpected error while processing your request.",
  onRetry,
}: ServerErrorStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[8px] border border-destructive/20 bg-destructive/5 p-12 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10 text-destructive mb-4">
        <AlertTriangle className="h-8 w-8" />
      </div>
      <h3 className="text-base font-semibold text-foreground">
        Server Error (HTTP {statusCode})
      </h3>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">
        {message}
      </p>
      {onRetry && (
        <div className="mt-6">
          <Button onClick={onRetry} variant="outline" size="sm">
            <RefreshCw className="mr-2 h-4 w-4" />
            Try Again
          </Button>
        </div>
      )}
    </div>
  );
}
