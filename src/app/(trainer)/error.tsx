"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";

export default function TrainerError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center justify-center rounded-[8px] border border-[#E5E7EB] bg-white px-6 py-12 text-center">
      <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-[10px] bg-red-50 text-destructive">
        <AlertTriangle className="h-5 w-5" aria-hidden="true" />
      </span>
      <p className="text-[15px] font-semibold text-[#142B49]">This page could not be displayed</p>
      <p className="mt-1 max-w-md text-[13px] text-[#64748B]">Something went wrong while showing this page. Try again, or open another page from the menu.</p>
      <Button variant="outline" size="sm" className="mt-4" onClick={reset}>
        <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
        Try again
      </Button>
    </div>
  );
}
