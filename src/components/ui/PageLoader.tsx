import React from "react";
import Image from "next/image";
import { BarChart3, BookOpen, Calendar, GraduationCap } from "lucide-react";
import { TrainerPortalBackground } from "@/components/layouts/TrainerPortalBackground";

interface PageLoaderProps {
  /** Accessible name only; no visible loading text is shown. */
  label?: string;
  sublabel?: string;
  fullScreen?: boolean;
}

const ORBIT_ICONS = [
  {
    Icon: GraduationCap,
    name: "Courses",
    slotClass: "left-1/2 top-0 -translate-x-1/2 -translate-y-1/2",
    delayClass: "pl-delay-0",
  },
  {
    Icon: BookOpen,
    name: "Learning materials",
    slotClass: "right-0 top-1/2 translate-x-1/2 -translate-y-1/2",
    delayClass: "pl-delay-1",
  },
  {
    Icon: Calendar,
    name: "Calendar",
    slotClass: "bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2",
    delayClass: "pl-delay-2",
  },
  {
    Icon: BarChart3,
    name: "Reports",
    slotClass: "left-0 top-1/2 -translate-x-1/2 -translate-y-1/2",
    delayClass: "pl-delay-3",
  },
] as const;

/**
 * Shared Trainer Portal loader: a stationary logo inside two counter-rotating orbits, with four upright, gently
 * floating icons positioned around the ring using static Tailwind layout classes and globals.css keyframes.
 * Honours prefers-reduced-motion (animations stop while icons remain positioned around the logo).
 */
export function PageLoader({ label = "Loading", sublabel = "Trainer Portal", fullScreen = true }: PageLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label}
      className={
        fullScreen
          ? "relative flex min-h-dvh w-full items-center justify-center overflow-hidden bg-[#FDF1EE] px-4 py-8"
          : "relative flex h-full min-h-[60vh] w-full items-center justify-center overflow-hidden px-4 py-8"
      }
    >
      {fullScreen && (
        <>
          <TrainerPortalBackground />
          <div
            aria-hidden="true"
            className="pl-bg-drift pointer-events-none absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-80 blur-3xl sm:h-[520px] sm:w-[520px]"
            style={{
              background:
                "radial-gradient(circle, rgba(250, 225, 217, 0.72) 0%, rgba(253, 243, 240, 0.38) 45%, rgba(253, 241, 238, 0) 75%)",
            }}
          />
        </>
      )}

      <div className="relative z-10 flex flex-col items-center text-center">
        <div className="relative m-[19px] h-[168px] w-[168px] sm:m-5 sm:h-[210px] sm:w-[210px]" aria-hidden="true">
          <span className="pl-glow pointer-events-none absolute inset-[24%] rounded-full" />

          <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="pl-ripple h-[72px] w-[72px] rounded-full border border-[#DE896A]/40 sm:h-[76px] sm:w-[76px]" />
          </span>
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="pl-ripple pl-ripple-delay h-[72px] w-[72px] rounded-full border border-[#DE896A]/40 sm:h-[76px] sm:w-[76px]" />
          </span>

          <span className="pointer-events-none absolute inset-0 rounded-full border border-[#DE896A]/30" />
          <span className="pl-ring-inner pointer-events-none absolute inset-[15%] rounded-full border border-dashed border-[#DE896A]/30" />
          <span className="pl-particle pointer-events-none absolute inset-0 rounded-full" />
          <span className="pl-particle-dot pointer-events-none absolute inset-0 rounded-full" />

          <div className="pl-outer-spin absolute inset-0 rounded-full">
            {ORBIT_ICONS.map(({ Icon, name, slotClass, delayClass }) => (
              <div
                key={name}
                className={`absolute flex h-[38px] w-[38px] items-center justify-center sm:h-[40px] sm:w-[40px] ${slotClass}`}
              >
                <div className="pl-upright h-full w-full">
                  <div
                    className={`pl-float flex h-full w-full items-center justify-center rounded-xl border border-white/95 bg-white text-[#DE896A] shadow-[0_8px_18px_-8px_rgba(20,43,73,0.2),0_1px_3px_rgba(20,43,73,0.06)] ${delayClass}`}
                  >
                    <Icon className="h-[17px] w-[17px] stroke-[1.8]" />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="flex h-[72px] w-[72px] items-center justify-center rounded-[20px] border border-[#E5E7EB]/90 bg-white shadow-[0_14px_30px_-12px_rgba(20,20,19,0.16),0_4px_10px_-4px_rgba(222,137,106,0.22)] sm:h-[76px] sm:w-[76px]">
              <Image
                src="/assets/favicon-sidebar.png"
                alt=""
                width={44}
                height={44}
                priority
                className="h-[44px] w-[44px] object-contain"
              />
            </div>
          </div>
        </div>

        <div className="pl-enter mt-5 flex flex-col items-center">
          <p className="text-[24px] font-semibold leading-none tracking-[-0.02em] text-[#141413]">
            Teq<span className="text-primary-500">Certify</span>
          </p>
          {sublabel && (
            <p className="mt-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#64748B]">{sublabel}</p>
          )}
        </div>
      </div>
    </div>
  );
}
