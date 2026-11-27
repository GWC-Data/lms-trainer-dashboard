import React from "react";
import { BrandLogo } from "@/components/brand/BrandLogo";

export function AuthCardWrapper({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-8">
        <div className="flex flex-col items-center text-center">
          <BrandLogo height={40} />
          <p className="mt-2 text-xs font-medium text-muted-foreground">Verified Educational &amp; Training Ecosystem</p>
        </div>
        {children}
      </div>
    </div>
  );
}
