import React from "react";
import { GraduationCap } from "lucide-react";

export function AuthCardWrapper({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-8">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md mb-3">
            <GraduationCap className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            TecQCertify LMS
          </h1>
          <p className="mt-1 text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Verified Educational & Training Ecosystem
          </p>
        </div>
        {children}
      </div>
    </div>
  );
}
