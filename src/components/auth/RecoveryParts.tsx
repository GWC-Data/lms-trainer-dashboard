import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { cn } from "@/lib/utils";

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

/** Shared flat blush container + TeqCertify branding + compact 440px white card for recovery routes. */
export function AuthRecoveryShell({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-[#FDF1EE] px-4 py-8 sm:px-6">
      <div className="nf-enter flex w-full max-w-[440px] flex-col items-center gap-[24px]">
        <div className="flex flex-col items-center text-center">
          <BrandLogo height={40} className="items-center" />
          <p className="mt-2 text-[12px] font-medium text-[#64748B]">
            Verified Educational &amp; Training Ecosystem
          </p>
        </div>

        <section
          aria-label={label}
          className="w-full max-w-[440px] rounded-[10px] border border-[#E5E7EB] bg-white p-[28px] shadow-[0_4px_20px_-4px_rgba(20,43,73,0.06)]"
        >
          {children}
        </section>
      </div>
    </main>
  );
}

/** Centered icon badge, 24px navy heading, and 14px muted subtitle shared by recovery states. */
export function RecoveryCardHeader({
  icon,
  tone = "brand",
  iconSize = "md",
  title,
  description,
}: {
  icon: React.ReactNode;
  tone?: "brand" | "success" | "danger";
  iconSize?: "md" | "lg";
  title: string;
  description: string;
}) {
  return (
    <div className="text-center">
      <div
        className={cn(
          "mx-auto mb-4 flex items-center justify-center",
          iconSize === "lg" ? "form-pop h-14 w-14 rounded-[14px]" : "h-12 w-12 rounded-[12px]",
          tone === "success"
            ? "bg-[#E6F7EE] text-[#2FAE6B]"
            : tone === "danger"
              ? "bg-destructive/10 text-destructive"
              : "bg-[#FDF3F0] text-[#DE896A]"
        )}
      >
        {icon}
      </div>
      <h1 className="text-[24px] font-semibold leading-8 tracking-[-0.015em] text-[#142B49]">
        {title}
      </h1>
      <p className="mt-2 text-[14px] font-normal leading-[21px] text-[#64748B]">{description}</p>
    </div>
  );
}

/** Subtle horizontal divider with centered Back to Sign In link. */
export function RecoveryBackLink({ label = "Back to sign in" }: { label?: string }) {
  return (
    <div className="mt-5 border-t border-[#E5E7EB] pt-5 text-center">
      <Link
        href="/login"
        className="inline-flex items-center justify-center gap-1.5 rounded-[6px] px-2 py-1 text-[13px] font-medium text-[#64748B] transition-colors hover:text-[#142B49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
      >
        <ArrowLeft className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>{label}</span>
      </Link>
    </div>
  );
}
