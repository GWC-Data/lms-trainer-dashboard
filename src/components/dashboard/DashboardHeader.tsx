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
    <div className="relative flex flex-col sm:flex-row sm:items-center overflow-hidden rounded-2xl border border-slate-300 bg-white min-h-[180px] md:min-h-[205px] shadow-md hover:shadow-lg hover:border-orange-400 transition-all">
      {/* Right background image */}
      <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[54%] sm:block">
        <Image
          src="/assets/trainer-banner.jpg"
          alt="Trainer with students"
          fill
          className="object-cover object-[center_25%]"
          priority
        />
        <div className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-white via-white/85 to-transparent" />
      </div>

      {/* Top-right date chip & refresh overlay */}
      <div className="relative z-20 flex flex-wrap items-center gap-2 px-6 pt-4 sm:px-0 sm:pt-0 sm:absolute sm:right-4 sm:top-4">
        <div className="flex items-center gap-1.5 rounded-xl border border-[#F3E3D9] bg-white/95 px-3 py-1.5 text-xs font-medium text-[#102747] shadow-sm">
          <Calendar className="h-3.5 w-3.5 text-[#FF6500]" />
          <span>{todayFormatted}</span>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="flex items-center gap-1.5 rounded-xl border border-[#F3E3D9] bg-white/95 px-3 py-1.5 text-xs font-medium text-[#102747] shadow-sm hover:bg-[#FFF0E6] hover:text-[#FF6500] transition-colors cursor-pointer disabled:opacity-50"
          title="Refresh dashboard data"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin text-[#FF6500]" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Left hero content */}
      <div className="relative z-10 flex h-full max-w-full sm:max-w-[56%] flex-col justify-center gap-2.5 px-6 pb-6 pt-4 sm:py-6 md:px-10">
        <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#64748B]">
          <span>YOUR TEACHING JOURNEY</span>
          <span className="h-0.5 w-8 rounded-full bg-[#FF6500]" />
        </div>
        <h1 className="page-title">
          {greeting},{" "}
          <span className="text-[#FF6500]">{trainerFirstName || "Trainer"}!</span>
        </h1>
        <p className="page-subtitle">
          Let&apos;s guide your learners and make today&apos;s sessions count.
        </p>
      </div>
    </div>
  );
}
