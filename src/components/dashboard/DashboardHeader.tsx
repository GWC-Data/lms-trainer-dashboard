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
    <div className="relative flex items-center overflow-hidden rounded-2xl border border-[#F2DED2] bg-gradient-to-r from-[#FFFCFA] via-[#FFF7F2] to-[#FFF1E8] min-h-[180px] md:min-h-[205px] shadow-[0_2px_10px_rgba(23,43,69,0.05)]">
      {/* Right background image */}
      <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[54%] sm:block">
        <Image
          src="/assets/trainer-banner.jpg"
          alt="Trainer with students"
          fill
          className="object-cover object-[center_25%]"
          priority
        />
        <div className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-[#FFF7F2] via-[#FFF7F2]/80 to-transparent" />
      </div>

      {/* Top-right date chip & refresh overlay */}
      <div className="absolute right-4 top-4 z-20 flex items-center gap-2">
        <div className="flex items-center gap-1.5 rounded-xl border border-[#F2DED2] bg-white/90 px-3 py-1.5 text-xs font-medium text-[#172B45] shadow-sm">
          <Calendar className="h-3.5 w-3.5 text-[#F36B16]" />
          <span>{todayFormatted}</span>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="flex items-center gap-1.5 rounded-xl border border-[#F2DED2] bg-white/90 px-3 py-1.5 text-xs font-medium text-[#172B45] shadow-sm hover:bg-white hover:text-[#F36B16] transition-colors cursor-pointer disabled:opacity-50"
          title="Refresh dashboard data"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin text-[#F36B16]" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Left hero content */}
      <div className="relative z-10 flex h-full max-w-full sm:max-w-[56%] flex-col justify-center gap-2.5 px-6 py-6 md:px-10">
        <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#64748B]">
          <span>YOUR TEACHING JOURNEY</span>
          <span className="h-0.5 w-8 rounded-full bg-[#F36B16]" />
        </div>
        <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight text-[#172B45]">
          {greeting},{" "}
          <span className="text-[#F36B16]">{trainerFirstName || "Trainer"}!</span>
        </h1>
        <p className="text-sm md:text-[15px] text-[#64748B]">
          Let&apos;s guide your learners and make today&apos;s sessions count.
        </p>
      </div>
    </div>
  );
}
