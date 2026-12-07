"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ChevronRight, Menu } from "lucide-react";
import { useAppDispatch } from "@/store/hooks";
import { toggleMobileDrawer } from "@/store/slices/uiSlice";
import { UUID_SEGMENT, useCrumbTitles, useCrumbTrails } from "@/lib/crumbTitles";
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
  projects: "Projects",
  attachment: "Preview",
  batches: "Batches",
  attendance: "Attendance",
  trainees: "Trainees",
  reports: "Reports",
  quiz: "Quiz",
  submissions: "Submissions",
  feedback: "Feedback",
  profile: "Account Settings",
  calendar: "Calendar",
  create: "Create",
  edit: "Edit",
};

/**
 * Routes that have a page (a `page.tsx`), as /trainer/... paths with `*` for a dynamic segment. A parent crumb is only a
 * link when its path is in this list; anything else (e.g. /trainer/calendar/<id>, /trainer/content, /trainer/projects/assignments)
 * is plain text so the browser never prefetches a URL that 404s. Keep in sync with src/app/(trainer)/trainer.
 */
const PAGE_ROUTES = new Set([
  "assessments", "assignments", "assignments/*", "assignments/*/attachment", "assignments/*/edit", "assignments/create",
  "attendance", "batches", "batches/*", "calendar", "calendar/*/edit", "calendar/create",
  "content/documents", "content/documents/*", "content/documents/*/edit", "content/documents/create",
  "content/modules", "content/modules/*", "content/modules/*/edit", "content/modules/create",
  "courses", "courses/*", "dashboard", "feedback", "profile", "projects", "projects/*", "projects/assignments/*",
  "quizzes", "quizzes/*", "quizzes/*/edit", "quizzes/create", "quizzes/submissions", "quizzes/submissions/*", "reports", "reports/quiz", "settings", "trainees", "trainees/*",
]);

const routeExists = (segments: string[]): boolean =>
  PAGE_ROUTES.has(segments.map((s) => (UUID_SEGMENT.test(s) ? "*" : s)).join("/"));

function CrumbLabel({ href, className, children }: { href?: string; className?: string; children: React.ReactNode }) {
  return href ? <Link href={href} className={className}>{children}</Link> : <span className={className} aria-current="page">{children}</span>;
}

export function TrainerTopbar() {
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const crumbTitles = useCrumbTitles();
  const trails = useCrumbTrails();

  const segments = pathname.split("/").filter(Boolean);
  const displaySegments = segments.filter((s) => s !== "trainer");

  const crumbs =
    displaySegments.length === 0
      ? ["Dashboard"]
      : displaySegments.map((s) => (UUID_SEGMENT.test(s) ? crumbTitles[s] ?? "Details" : LABELS[s] || s));
  // A page may publish its own trail for this exact path (labels + links to routes that exist).
  const trail = trails[pathname];
  const items: Array<{ label: string; href?: string }> = trail
    ? trail
    : crumbs.map((label, i) => ({
        label,
        href: i < crumbs.length - 1 && routeExists(displaySegments.slice(0, i + 1)) ? "/" + ["trainer", ...displaySegments.slice(0, i + 1)].join("/") : undefined,
      }));

  return (
    <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center justify-between border-b border-[#E5E7EB] bg-white px-3 transition-all sm:px-4 lg:px-5">
      <div className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-[#64748B]">
        <button
          type="button"
          onClick={() => dispatch(toggleMobileDrawer())}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] text-[#64748B] hover:bg-primary-50 hover:text-primary-800 border border-[#E5E7EB] sm:border-transparent sm:hover:border-[#E5E7EB] transition-colors cursor-pointer md:hidden"
          aria-label="Toggle Navigation Drawer"
        >
          <Menu className="h-4 w-4" />
        </button>

        {/* Mobile-only page title */}
        <span className="font-medium text-[#142B49] text-[13px] sm:hidden truncate">
          {items[items.length - 1]?.label || "Dashboard"}
        </span>

        {/* Desktop full breadcrumbs */}
        <div className="hidden min-w-0 sm:flex items-center gap-1.5">
          <Link
            href="/trainer/dashboard"
            className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#64748B] hover:bg-primary-50 hover:text-primary-800 transition-colors shrink-0"
            title="Dashboard"
            aria-label="Dashboard"
          >
            <Home className="h-4 w-4" />
          </Link>
          {items.map((item, i) => (
            <span key={i} className="flex min-w-0 items-center gap-1.5">
              <ChevronRight className="h-4 w-4 shrink-0 text-[#64748B]/60" aria-hidden="true" />
              <CrumbLabel
                href={i < items.length - 1 ? item.href : undefined}
                className={
                  i === items.length - 1
                    ? "max-w-[260px] font-medium text-[#142B49] text-[13px] truncate"
                    : "max-w-[200px] font-medium text-[13px] text-[#64748B] truncate hover:text-[#142B49] transition-colors"
                }
              >
                {item.label}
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
