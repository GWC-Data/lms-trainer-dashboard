"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ChevronRight, Menu } from "lucide-react";
import { useAppDispatch } from "@/store/hooks";
import { toggleMobileDrawer } from "@/store/slices/uiSlice";
import { UUID_SEGMENT, useCrumbTitles } from "@/lib/crumbTitles";
import { TrainerNotificationMenu } from "@/components/layouts/TrainerNotificationMenu";

const LABELS: Record<string, string> = {
  trainer: "Trainer",
  dashboard: "Dashboard",
  courses: "Courses",
  content: "Content",
  modules: "Modules",
  documents: "Materials",
  quizzes: "Quizzes",
  assessments: "Assessments",
  assignments: "Assignments",
  batches: "Batches",
  attendance: "Attendance",
  trainees: "Trainees",
  reports: "Reports",
  feedback: "Support & feedback",
  profile: "Profile & Settings",
  calendar: "Calendar",
};

function CrumbLabel({ href, className, children }: { href?: string; className?: string; children: React.ReactNode }) {
  return href ? <Link href={href} className={className}>{children}</Link> : <span className={className} aria-current="page">{children}</span>;
}

export function TrainerTopbar() {
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const crumbTitles = useCrumbTitles();

  const segments = pathname.split("/").filter(Boolean);
  const displaySegments = segments.filter((s) => s !== "trainer");

  const crumbs =
    displaySegments.length === 0
      ? ["Dashboard"]
      : displaySegments.map((s) => (UUID_SEGMENT.test(s) ? crumbTitles[s] ?? "Details" : LABELS[s] || s));

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between border-b border-[#F3E3D9] bg-white px-3 sm:px-5 transition-all">
      <div className="flex min-w-0 items-center gap-2 text-xs sm:text-sm text-[#64748B]">
        <button
          type="button"
          onClick={() => dispatch(toggleMobileDrawer())}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#64748B] hover:bg-[#FFF0E6] hover:text-[#FF6500] border border-[#F3E3D9] sm:border-transparent sm:hover:border-[#F3E3D9] transition-all cursor-pointer md:hidden"
          aria-label="Toggle Navigation Drawer"
        >
          <Menu className="h-4 w-4" />
        </button>

        {/* Mobile-only page title */}
        <span className="font-bold text-[#102747] text-sm sm:hidden truncate">
          {crumbs[crumbs.length - 1] || "Dashboard"}
        </span>

        {/* Desktop full breadcrumbs */}
        <div className="hidden sm:flex items-center gap-1.5 truncate">
          <Link
            href="/trainer/dashboard"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#FFF0E6] hover:text-[#FF6500] transition-colors shrink-0"
            title="Dashboard"
            aria-label="Dashboard"
          >
            <Home className="h-3.5 w-3.5" />
          </Link>
          {crumbs.map((crumb, i) => (
            <span key={i} className="flex items-center gap-1.5 truncate">
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#64748B]/60" aria-hidden="true" />
              <CrumbLabel
                href={i < crumbs.length - 1 && displaySegments[i] !== "content" ? "/" + ["trainer", ...displaySegments.slice(0, i + 1)].join("/") : undefined}
                className={
                  i === crumbs.length - 1
                    ? "font-semibold text-[#102747] text-xs sm:text-sm truncate"
                    : "text-xs sm:text-sm text-[#64748B] truncate hover:text-[#102747] transition-colors"
                }
              >
                {crumb}
              </CrumbLabel>
            </span>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <TrainerNotificationMenu />
      </div>
    </header>
  );
}
