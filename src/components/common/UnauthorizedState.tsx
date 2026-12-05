import React from "react";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import Link from "next/link";

interface UnauthorizedStateProps {
  requiredRole?: string;
  message?: string;
}

export function UnauthorizedState({
  requiredRole,
  message = "You do not have authorization to view this section.",
}: UnauthorizedStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[8px] border border-red-200 bg-red-50/50 p-12 text-center dark:border-red-950 dark:bg-red-950/20">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-100 text-red-600 mb-4 dark:bg-red-900/50 dark:text-red-400">
        <ShieldAlert className="h-8 w-8" />
      </div>
      <h3 className="text-base font-semibold text-red-900 dark:text-red-200">
        Access Restricted (HTTP 403)
      </h3>
      <p className="mt-1 max-w-sm text-sm text-red-800/80 dark:text-red-300/80">
        {message}
        {requiredRole && ` This view requires the ${requiredRole} role.`}
      </p>
      <div className="mt-6 flex gap-3">
        <Link href="/login">
          <Button variant="outline" size="sm">
            Sign In with Different Account
          </Button>
        </Link>
      </div>
    </div>
  );
}
