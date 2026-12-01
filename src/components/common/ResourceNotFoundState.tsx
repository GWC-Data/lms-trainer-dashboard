import React from "react";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/Button";
import Link from "next/link";

interface ResourceNotFoundStateProps {
  resourceName?: string;
  resourceId?: string;
  backHref?: string;
  backLabel?: string;
}

export function ResourceNotFoundState({
  resourceName = "Record",
  resourceId,
  backHref,
  backLabel = "Go Back",
}: ResourceNotFoundStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[8px] border border-[#E5E7EB] bg-white p-12 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted text-muted-foreground mb-4">
        <SearchX className="h-8 w-8 stroke-[1.5]" />
      </div>
      <h3 className="text-base font-semibold text-foreground">
        {resourceName} Not Found
      </h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        The requested {resourceName.toLowerCase()}
        {resourceId ? ` (ID: ${resourceId})` : ""} does not exist or has been removed from the system.
      </p>
      {backHref && (
        <div className="mt-6">
          <Link href={backHref}>
            <Button variant="outline" size="sm">
              {backLabel}
            </Button>
          </Link>
        </div>
      )}
    </div>
  );
}
