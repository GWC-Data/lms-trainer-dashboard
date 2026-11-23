import React from "react";
import { Loader2 } from "lucide-react";

interface PageLoaderProps {
  label?: string;
}

export function PageLoader({ label = "Loading TecQCertify LMS..." }: PageLoaderProps) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center space-y-4">
      <div className="relative flex items-center justify-center">
        <div className="h-12 w-12 rounded-full border-4 border-muted border-t-primary animate-spin" />
        <Loader2 className="absolute h-5 w-5 text-primary animate-pulse" />
      </div>
      <p className="text-sm font-medium text-muted-foreground animate-pulse" suppressHydrationWarning>{label}</p>
    </div>
  );
}
