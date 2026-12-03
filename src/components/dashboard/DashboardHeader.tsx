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
    <section
      aria-label="Welcome banner"
      className="relative flex flex-col overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white shadow-card sm:min-h-[164px] sm:flex-row sm:items-stretch"
    >
      {/* Right classroom photo integrated with smooth horizontal gradient blend */}
      <div className="relative h-[136px] w-full shrink-0 sm:order-2 sm:h-auto sm:w-[42%] md:w-[45%] max-w-[520px]">
        <Image
          src="/assets/trainer-banner.jpg"
          alt="Trainer engaging with students in classroom"
          fill
          sizes="(max-width: 640px) 100vw, 520px"
          quality={95}
          className="object-cover object-[center_36%]"
          priority
        />
        <div
          aria-hidden="true"
          className="hidden sm:block absolute inset-y-0 left-0 w-20"
          style={{
            background: "linear-gradient(to right, #FFFFFF 0%, rgba(255, 255, 255, 0.72) 45%, rgba(255, 255, 255, 0) 100%)",
          }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-8 sm:hidden"
          style={{
            background: "linear-gradient(to top, #FFFFFF 0%, rgba(255, 255, 255, 0) 100%)",
          }}
        />

        {/* Refresh button cleanly positioned over the upper-right frame */}
        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="absolute right-3 top-3 z-20 inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-[#E5E7EB] bg-white/95 px-3 text-[12px] font-medium text-[#142B49] shadow-xs backdrop-blur-xs transition-colors hover:border-[#DE896A]/50 hover:bg-[#FDF3F0] hover:text-[#8C4438] cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none"
          title="Refresh dashboard data"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin text-[#DE896A] motion-reduce:animate-none" : "text-[#64748B]"}`}
            aria-hidden="true"
          />
          <span>{isRefreshing ? "Refreshing…" : "Refresh"}</span>
        </button>
      </div>

      {/* Left hero copy */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col justify-center px-5 pb-5 pt-3 sm:order-1 sm:px-6 sm:py-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-[5px] bg-[#FDF3F0] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8C4438]">
            Teaching overview
          </span>
          {todayFormatted && (
            <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-[#E5E7EB] bg-[#F8FAFC] px-2 py-0.5 text-[11.5px] font-medium text-[#64748B]">
              <Calendar className="h-3 w-3 text-[#DE896A]" aria-hidden="true" />
              <span>{todayFormatted}</span>
            </span>
          )}
        </div>

        <h1 className="welcome-title mt-2.5 break-words text-[#142B49]">
          {greeting},{" "}
          <span className="text-[#DE896A]">{trainerFirstName || "Trainer"}!</span>
        </h1>
        <p className="mt-1.5 max-w-xl text-[13px] font-normal leading-5 text-[#64748B]">
          Track your assigned institutions, active cohorts, upcoming classes, and pending evaluations in one place.
        </p>
      </div>
    </section>
  );
}
