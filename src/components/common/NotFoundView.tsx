"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, LayoutDashboard } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { TrainerPortalBackground } from "@/components/layouts/TrainerPortalBackground";
import { Button } from "@/components/ui/Button";
import { useAppSelector } from "@/store/hooks";
import styles from "./NotFoundView.module.css";

function NotFoundIllustration() {
  return (
    <svg
      viewBox="0 0 220 136"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="h-[124px] w-[200px] sm:h-[136px] sm:w-[220px]"
    >
      {/* Subtle oversized 404 backdrop integrated into the illustration */}
      <text
        x="110"
        y="94"
        textAnchor="middle"
        fill="#141413"
        fillOpacity="0.065"
        fontSize="74"
        fontWeight="700"
        letterSpacing="-0.04em"
        fontFamily="inherit"
      >
        404
      </text>

      {/* Soft warm halo */}
      <circle cx="110" cy="68" r="50" fill="#FDF3F0" fillOpacity="0.9" />
      <circle
        cx="110"
        cy="68"
        r="49.5"
        stroke="#DE896A"
        strokeOpacity="0.2"
        strokeDasharray="4 4"
      />

      {/* Lightweight document card */}
      <rect
        x="62"
        y="26"
        width="82"
        height="80"
        rx="10"
        fill="#FFFFFF"
        stroke="#E5E7EB"
        strokeWidth="1.5"
      />
      <path
        d="M62 36C62 30.4772 66.4772 26 72 26H134C139.523 26 144 30.4772 144 36V40H62V36Z"
        fill="#FDF1EE"
      />
      <rect x="72" y="31.5" width="18" height="3.5" rx="1.75" fill="#DE896A" fillOpacity="0.85" />
      <circle cx="132" cy="33.25" r="2" fill="#CBD5E1" />

      {/* Document content lines */}
      <rect x="72" y="51" width="42" height="5" rx="2.5" fill="#141413" fillOpacity="0.14" />
      <rect x="72" y="63" width="58" height="4" rx="2" fill="#CBD5E1" fillOpacity="0.7" />
      <rect x="72" y="73" width="46" height="4" rx="2" fill="#E2E8F0" />
      <path
        d="M72 86H100"
        stroke="#CBD5E1"
        strokeWidth="3.25"
        strokeLinecap="round"
        strokeDasharray="5 5"
      />

      {/* Gently animated magnifying glass */}
      <g className={styles.lensFloat}>
        <circle
          cx="138"
          cy="82"
          r="21"
          fill="#FFFFFF"
          stroke="#E5E7EB"
          strokeWidth="1.5"
        />
        <circle
          cx="138"
          cy="82"
          r="16.5"
          fill="#FDF3F0"
          stroke="#DE896A"
          strokeWidth="2"
        />
        <path
          d="M132.75 76.75L143.25 87.25M143.25 76.75L132.75 87.25"
          stroke="#141413"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <path
          d="M153.5 97.5L164 108"
          stroke="#DE896A"
          strokeWidth="3.25"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

/**
 * Minimal, branded 404 Not Found view for the TeqCertify Trainer Portal.
 */
export function NotFoundView() {
  const router = useRouter();
  const { user, isBootstrapping } = useAppSelector((state) => state.auth);
  const canVisitPortal = Boolean(user) || isBootstrapping;
  const primaryHref = canVisitPortal ? "/trainer/dashboard" : "/login";

  const handleGoBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      let canUseHistory = document.referrer === "";
      if (!canUseHistory && document.referrer) {
        try {
          canUseHistory = new URL(document.referrer).origin === window.location.origin;
        } catch {
          canUseHistory = false;
        }
      }
      if (canUseHistory) {
        router.back();
        return;
      }
    }
    router.push(primaryHref);
  };

  return (
    <div className="relative flex min-h-dvh w-full flex-col bg-[#FDF1EE] text-[#141413]">
      <TrainerPortalBackground />

      {/* Compact Top-Left Branding Header */}
      <header className="relative z-10 flex shrink-0 items-center px-5 py-4 sm:px-8">
        <Link
          href={primaryHref}
          aria-label="TeqCertify Trainer Portal"
          className="inline-flex rounded-[8px] px-1.5 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
        >
          <BrandLogo height={24} portalLabel="Trainer Portal" />
        </Link>
      </header>

      {/* Centered Error Content */}
      <main
        aria-labelledby="not-found-title"
        className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 py-6 text-center sm:px-6"
      >
        <div className={`${styles.enter} flex w-full max-w-[460px] flex-col items-center`}>
          <NotFoundIllustration />

          <div className="mt-4 inline-flex items-center gap-1.5 rounded-[6px] border border-primary-500/25 bg-primary-50 px-2.5 py-1 text-[11px] font-semibold uppercase leading-none tracking-[0.1em] text-primary-900">
            <span className="h-1.5 w-1.5 rounded-full bg-primary-500" aria-hidden="true" />
            <span>Error 404</span>
          </div>

          <h1
            id="not-found-title"
            className="mt-3.5 text-[26px] font-semibold leading-[1.18] tracking-[-0.02em] text-[#141413] sm:text-[30px]"
          >
            Page not found
          </h1>

          <p className="mt-2.5 max-w-[390px] text-[13px] font-normal leading-[1.6] text-[#64748B]">
            The page you&rsquo;re looking for may have been moved, removed, or is
            temporarily unavailable.
          </p>

          <div className="mt-6 flex w-full flex-col-reverse items-stretch justify-center gap-2.5 sm:w-auto sm:flex-row sm:items-center sm:gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={handleGoBack}
              className="h-[38px] max-sm:min-h-11 rounded-[8px] border-[#E5E7EB] bg-white px-4 text-[13px] font-medium text-[#475569] transition-colors duration-150 hover:border-[#CBD5E1] hover:bg-[#F8FAFC] hover:text-[#141413] focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
            >
              <ArrowLeft className="mr-2 h-4 w-4 shrink-0" aria-hidden="true" />
              Go back
            </Button>

            <Button
              asChild
              variant="default"
              className="h-[38px] max-sm:min-h-11 rounded-[8px] bg-primary-500 px-4 text-[13px] font-medium text-white transition-colors duration-150 hover:bg-primary-700 active:bg-primary-800 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
            >
              <Link href={primaryHref}>
                <LayoutDashboard className="mr-2 h-4 w-4 shrink-0" aria-hidden="true" />
                Back to dashboard
              </Link>
            </Button>
          </div>

          <p className="mt-5 text-[12px] font-normal leading-5 text-[#64748B]">
            <Link
              href={canVisitPortal ? "/trainer/courses" : "/login"}
              className="rounded-[4px] font-medium text-[#141413] underline decoration-[#CBD5E1] underline-offset-4 transition-colors hover:text-primary-900 hover:decoration-primary-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
            >
              View courses
            </Link>
            <span aria-hidden="true" className="mx-2 text-[#CBD5E1]">
              ·
            </span>
            <Link
              href={canVisitPortal ? "/trainer/feedback" : "/login"}
              className="rounded-[4px] font-medium text-[#141413] underline decoration-[#CBD5E1] underline-offset-4 transition-colors hover:text-primary-900 hover:decoration-primary-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
            >
              Contact support
            </Link>
          </p>
        </div>
      </main>

      {/* Subtle Footer */}
      <footer className="relative z-10 shrink-0 px-5 py-3 text-center text-[11.5px] text-[#94A3B8]">
        TeqCertify Trainer Portal
      </footer>
    </div>
  );
}
