import React from "react";
import Image from "next/image";
import { BarChart3, BookOpen, Calendar, GraduationCap } from "lucide-react";
import { TrainerPortalBackground } from "@/components/layouts/TrainerPortalBackground";
import styles from "./PageLoader.module.css";

interface PageLoaderProps {
  label?: string;
  sublabel?: string;
  fullScreen?: boolean;
}

/**
 * Branded Trainer Portal loading screen with soft radial ivory/peach depth,
 * floating 3D-style educational elements, and a smooth indeterminate bar.
 * Remains strictly bound to real initialization and auth states.
 */
export function PageLoader({
  label = "Getting your workspace ready…",
  sublabel = "Trainer Portal",
  fullScreen = true,
}: PageLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={
        fullScreen
          ? "relative flex min-h-dvh w-full flex-col items-center justify-center overflow-hidden bg-[#FDF1EE] px-4 py-8"
          : "relative flex min-h-[60vh] w-full flex-col items-center justify-center overflow-hidden px-4 py-8"
      }
    >
      {fullScreen && (
        <>
          <TrainerPortalBackground />
          {/* Subtle animated warm blush radial glow */}
          <div
            aria-hidden="true"
            className={`${styles.bgDrift} pointer-events-none absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-80 blur-3xl sm:h-[520px] sm:w-[520px]`}
            style={{
              background:
                "radial-gradient(circle, rgba(250, 225, 217, 0.72) 0%, rgba(253, 243, 240, 0.38) 45%, rgba(253, 241, 238, 0) 75%)",
            }}
          />
        </>
      )}

      <div className="relative z-10 flex flex-col items-center text-center">
        {/* Central orbital branding stage */}
        <div className="relative flex h-[184px] w-[220px] items-center justify-center sm:h-[200px] sm:w-[250px]">
          {/* Restrained decorative orbital circle */}
          <div
            aria-hidden="true"
            className={`${styles.orbitRing} pointer-events-none absolute h-[168px] w-[168px] rounded-full border border-dashed border-primary-500/25 sm:h-[188px] sm:w-[188px]`}
          >
            <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-primary-500/50" />
            <span className="absolute -bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-indigo-400/45" />
          </div>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute h-[126px] w-[126px] rounded-full border border-[#E5E7EB]/70 bg-white/35"
          />

          {/* Floating 3D-style educational elements */}
          <div
            aria-hidden="true"
            className={`${styles.floatA} pointer-events-none absolute left-2 top-2 flex h-10 w-10 items-center justify-center rounded-[12px] border border-white/90 bg-gradient-to-br from-white to-[#FDF3F0] text-primary-500 shadow-[0_10px_22px_-8px_rgba(20,20,19,0.14),inset_0_1px_0_rgba(255,255,255,0.9)]`}
          >
            <GraduationCap className="h-[18px] w-[18px] stroke-[1.8]" />
          </div>

          <div
            aria-hidden="true"
            className={`${styles.floatB} pointer-events-none absolute right-2 top-4 flex h-10 w-10 items-center justify-center rounded-[12px] border border-white/90 bg-gradient-to-br from-white to-[#EEF2FF] text-indigo-600 shadow-[0_10px_22px_-8px_rgba(16,39,71,0.16),inset_0_1px_0_rgba(255,255,255,0.9)]`}
          >
            <BookOpen className="h-[18px] w-[18px] stroke-[1.8]" />
          </div>

          <div
            aria-hidden="true"
            className={`${styles.floatC} pointer-events-none absolute bottom-4 left-3 flex h-9 w-9 items-center justify-center rounded-[11px] border border-white/90 bg-gradient-to-br from-white to-[#FFF7ED] text-amber-600 shadow-[0_10px_22px_-8px_rgba(16,39,71,0.15),inset_0_1px_0_rgba(255,255,255,0.9)]`}
          >
            <Calendar className="h-4 w-4 stroke-[1.8]" />
          </div>

          <div
            aria-hidden="true"
            className={`${styles.floatD} pointer-events-none absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-[11px] border border-white/90 bg-gradient-to-br from-white to-[#ECFDF5] text-emerald-600 shadow-[0_10px_22px_-8px_rgba(16,39,71,0.15),inset_0_1px_0_rgba(255,255,255,0.9)]`}
          >
            <BarChart3 className="h-4 w-4 stroke-[1.8]" />
          </div>

          {/* Central raised TeqCertify logo tile */}
          <div className="relative flex items-center justify-center">
            <span
              aria-hidden="true"
              className="absolute h-20 w-20 rounded-full bg-primary-500/15 blur-xl"
            />
            <div
              className={`${styles.logoTile} relative flex h-[72px] w-[72px] items-center justify-center rounded-[18px] border border-[#E5E7EB]/85 bg-white shadow-[0_16px_34px_-12px_rgba(20,20,19,0.14),0_4px_10px_-4px_rgba(222,137,106,0.2)]`}
            >
              <Image
                src="/assets/favicon-sidebar.png"
                alt="TeqCertify"
                width={44}
                height={44}
                priority
                className="h-[44px] w-[44px] object-contain"
              />
            </div>
          </div>
        </div>

        {/* Brand & Status Copy */}
        <div
          className={`${styles.contentEnter} mt-2 flex flex-col items-center`}
          style={{ animationDelay: "80ms" }}
        >
          <p className="text-[24px] font-semibold leading-none tracking-[-0.02em] text-[#141413]">
            Teq<span className="text-primary-500">Certify</span>
          </p>

          {sublabel && (
            <p className="mt-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#64748B]">
              {sublabel}
            </p>
          )}

          {/* Refined indeterminate indicator with smooth traveling highlight */}
          <div
            aria-hidden="true"
            className="mt-5 h-[3.5px] w-[176px] overflow-hidden rounded-full bg-primary-100"
          >
            <div
              className={`${styles.barTravel} h-full w-[42%] rounded-full bg-gradient-to-r from-[#DE896A] via-[#ECA08A] to-[#DE896A]`}
            />
          </div>

          <p
            className="mt-3.5 text-[13px] font-normal leading-5 text-[#64748B]"
            suppressHydrationWarning
          >
            {label}
          </p>
        </div>
      </div>
    </div>
  );
}
