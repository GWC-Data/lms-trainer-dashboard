import React from "react";
import Image from "next/image";
import { Calendar, RefreshCw } from "lucide-react";

interface DashboardHeaderProps {
  greeting: string;
  trainerFirstName: string;
  todayFormatted: string;
  onRefresh: () => void;
  isRefreshing: boolean;
}

export function DashboardHeader({
  greeting,
  trainerFirstName,
  todayFormatted,
  onRefresh,
  isRefreshing,
}: DashboardHeaderProps) {
  return (
    <div className="relative flex flex-col overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white min-h-[148px] sm:flex-row sm:items-center sm:min-h-[156px] md:h-[162px] lg:h-[168px] shadow-card transition-shadow">
      {/* Right classroom photo */}
      <div className="pointer-events-none relative h-[132px] w-full shrink-0 sm:absolute sm:inset-y-0 sm:right-0 sm:h-auto sm:w-[48%] md:w-[50%] max-w-[560px]">
        <Image
          src="/assets/trainer-banner.jpg"
          alt="Trainer engaging with students in classroom"
          fill
          sizes="(max-width: 640px) 100vw, 560px"
          quality={95}
          className="object-cover object-[center_38%]"
          priority
        />
        {/* Crisp left-edge transition into the white card without hazy blur */}
        <div
          aria-hidden="true"
          className="hidden sm:block absolute inset-y-0 left-0 w-12"
          style={{
            background: "linear-gradient(to right, #FFFFFF 0%, rgba(255, 255, 255, 0) 100%)",
          }}
        />
        {/* Soft bottom transition on stacked mobile layout */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-6 sm:hidden"
          style={{
            background: "linear-gradient(to top, #FFFFFF 0%, rgba(255, 255, 255, 0) 100%)",
          }}
        />
      </div>

      {/* Top-right date chip & refresh button */}
      <div className="relative z-20 flex flex-wrap items-center gap-2 px-5 pt-3 sm:px-0 sm:pt-0 sm:absolute sm:right-3 sm:top-2.5">
        <div className="inline-flex h-7 items-center gap-1.5 rounded-[6px] border border-[#E5E7EB] bg-white/95 px-2.5 text-[11.5px] font-medium text-[#142B49]">
          <Calendar className="h-3.5 w-3.5 text-[#DE896A]" aria-hidden="true" />
          <span>{todayFormatted}</span>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="inline-flex h-7 items-center gap-1.5 rounded-[6px] border border-[#E5E7EB] bg-white/95 px-2.5 text-[11.5px] font-medium text-[#142B49] hover:bg-[#FDF3F0] hover:text-[#8C4438] hover:border-[#DE896A]/40 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none"
          title="Refresh dashboard data"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin text-[#DE896A] motion-reduce:animate-none" : "text-[#64748B]"}`}
            aria-hidden="true"
          />
          <span>Refresh</span>
        </button>
      </div>

      {/* Left hero content */}
      <div className="relative z-10 flex w-full flex-col justify-center px-5 pb-4 pt-3 sm:max-w-[50%] sm:py-5 sm:px-6">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.15em] text-[#64748B]">
          YOUR TEACHING JOURNEY
        </p>
        <h1 className="welcome-title mt-1.5">
          {greeting},{" "}
          <span className="text-[#DE896A]">{trainerFirstName || "Trainer"}!</span>
        </h1>
        <p className="mt-1.5 text-[13px] font-normal leading-[1.45] text-[#64748B]">
          Let&apos;s guide your learners and make today&apos;s sessions count.
        </p>
      </div>
    </div>
  );
}
