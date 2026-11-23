"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutGrid,
  BookOpen,
  Boxes,
  FileText,
  ClipboardList,
  PencilLine,
  Layers,
  Calendar as CalendarIcon,
  UserCheck,
  Users,
  BarChart3,
  Settings,
  LogOut,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { toggleSidebar, setMobileDrawerOpen } from "@/store/slices/uiSlice";
import { logoutThunk } from "@/store/slices/authSlice";
import { Avatar, getInitials } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/Dialog";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavSection {
  label?: string;
  items: NavItem[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    items: [
      { href: "/trainer/dashboard", label: "Dashboard", icon: LayoutGrid },
      { href: "/trainer/courses", label: "Courses", icon: BookOpen },
    ],
  },
  {
    label: "Content Management",
    items: [
      { href: "/trainer/content/modules", label: "Modules", icon: Boxes },
      { href: "/trainer/content/documents", label: "Materials", icon: FileText },
    ],
  },
  {
    label: "Assessment",
    items: [
      { href: "/trainer/assessments", label: "Quizzes", icon: ClipboardList },
      { href: "/trainer/assignments", label: "Assignments", icon: PencilLine },
    ],
  },
  {
    label: "Operations",
    items: [
      { href: "/trainer/batches", label: "Batches", icon: Layers },
      { href: "/trainer/calendar", label: "Calendar", icon: CalendarIcon },
      { href: "/trainer/attendance", label: "Attendance", icon: UserCheck },
      { href: "/trainer/trainees", label: "Trainees", icon: Users },
      { href: "/trainer/reports", label: "Reports", icon: BarChart3 },
    ],
  },
  {
    label: "Account",
    items: [{ href: "/trainer/profile", label: "Settings", icon: Settings }],
  },
];

export function TrainerSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const isCollapsed = useAppSelector((state) => state.ui.isSidebarCollapsed);
  const isMobileOpen = useAppSelector((state) => state.ui.isMobileDrawerOpen);
  const { user } = useAppSelector((state) => state.auth);

  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const trainerName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    user?.name ||
    "Trainer";
  const trainerInitials = getInitials(trainerName);
  const trainerRole = user?.role || "TRAINER";

  const handleLogout = async () => {
    setShowLogoutConfirm(false);
    await dispatch(logoutThunk());
    router.replace("/login");
  };

  const closeMobile = () => {
    dispatch(setMobileDrawerOpen(false));
  };

  return (
    <>
      {/* Mobile backdrop */}
      {isMobileOpen && (
        <div
          onClick={closeMobile}
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px] transition-opacity md:hidden"
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          "h-full shrink-0 flex-col border-r border-[#F0DED4] bg-white transition-all duration-300 z-50",
          isMobileOpen
            ? "fixed inset-y-0 left-0 flex w-64 max-w-[80vw] shadow-2xl translate-x-0"
            : "hidden md:flex md:static md:translate-x-0",
          isCollapsed ? "md:w-16" : "md:w-56 lg:w-60"
        )}
      >
        {/* Brand Header */}
        <div
          className={cn(
            "flex h-14 shrink-0 items-center justify-between border-b border-[#F5E2DA]/80 px-4",
            isCollapsed && "md:justify-center md:px-0"
          )}
        >
          <Link
            href="/trainer/dashboard"
            onClick={closeMobile}
            className={cn(
              "flex items-center gap-2.5 overflow-hidden group",
              isCollapsed && "md:justify-center"
            )}
            title="TecQCertify Trainer Portal"
          >
            <div className="relative flex h-8 w-8 shrink-0 items-center justify-center">
              <Image
                src="/assets/favicon.png"
                alt="TecQCertify Logo"
                width={32}
                height={32}
                className="h-8 w-8 object-contain drop-shadow-xs"
                priority
              />
            </div>
            {(!isCollapsed || isMobileOpen) && (
              <div className="flex flex-col min-w-0">
                <span className="font-bol6 text-[15px] tracking-tight text-[#233047] leading-none">
                  TECQCERTIFY
                </span>
                <span className="text-[9px] font-bold text-[#DE896A] tracking-[0.18em] uppercase mt-1 leading-none">
                  TRAINER PORTAL
                </span>
              </div>
            )}
          </Link>

          {/* Close button for mobile drawer */}
          <button
            onClick={closeMobile}
            className="flex h-7.5 w-7.5 items-center justify-center rounded-lg text-[#B7A79D] hover:bg-[#FBECE7] hover:text-[#DE896A] md:hidden cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation items scroll area */}
        <nav className="flex-1 overflow-y-auto overflow-x-hidden px-2.5 pb-3 pt-2.5 space-y-0.5">
          {NAV_SECTIONS.map((section, idx) => (
            <div key={idx} className={cn(idx > 0 && (isCollapsed ? "mt-1.5" : "mt-2.5"))}>
              {section.label && !isCollapsed && (
                <p className="px-3 pb-1 pt-1 text-[9.5px] font-bold uppercase tracking-wider text-[#A49288]">
                  {section.label}
                </p>
              )}
              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  const isActive =
                    pathname === item.href ||
                    (item.href !== "/trainer/dashboard" && pathname.startsWith(item.href + "/"));
                  const Icon = item.icon;

                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={closeMobile}
                        className={cn(
                          "group flex items-center rounded-xl transition-all duration-150",
                          isCollapsed ? "md:justify-center p-2" : "gap-2.5 px-3 py-1.5",
                          isActive
                            ? "bg-gradient-to-r from-[#DE896A] to-[#E59779] text-white font-semibold shadow-xs shadow-[#DE896A]/20"
                            : "text-[#5C4A40] hover:bg-[#FDF3EE] hover:text-[#DE896A] font-medium"
                        )}
                        title={isCollapsed ? item.label : undefined}
                      >
                        <Icon className="h-4 w-4 shrink-0 group-hover:scale-105 transition-transform" />
                        {(!isCollapsed || isMobileOpen) && (
                          <span className="text-[12.5px] tracking-tight">{item.label}</span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* User Card & Collapse toggle Footer */}
        <div className={cn("p-2.5 shrink-0 border-t border-[#F5E2DA]", isCollapsed ? "px-1.5" : "px-2.5")}>
          <div
            className={cn(
              "flex items-center rounded-xl border border-[#F5E2DA] bg-[#FFFBF9] p-2 transition-all shadow-xs",
              isCollapsed ? "flex-col gap-2 justify-center py-2" : "gap-2.5"
            )}
          >
            <div className="relative shrink-0">
              <Avatar initials={trainerInitials} className="h-8 w-8 text-xs font-bold" />
              <span className="absolute bottom-0 right-0 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white" />
            </div>
            {!isCollapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-[#3A2A22]">{trainerName}</p>
                <p className="truncate text-[10.5px] font-medium text-[#8C7A70]">{trainerRole}</p>
              </div>
            )}
            <button
              onClick={() => setShowLogoutConfirm(true)}
              title="Log out"
              aria-label="Log out"
              className="flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-lg text-[#B7A79D] hover:bg-[#FBECE7] hover:text-[#DE896A] transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Desktop collapse toggle button */}
          <button
            onClick={() => dispatch(toggleSidebar())}
            className="mt-1.5 hidden md:flex w-full items-center justify-center gap-1.5 rounded-lg py-1 text-[11px] font-semibold text-[#A49288] hover:bg-[#FBECE7] hover:text-[#DE896A] transition-colors cursor-pointer"
          >
            {isCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
            {!isCollapsed && <span>Collapse Sidebar</span>}
          </button>
        </div>
      </aside>

      {/* Logout Confirmation Dialog */}
      <Dialog open={showLogoutConfirm} onOpenChange={setShowLogoutConfirm}>
        <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-[420px] p-6 rounded-2xl border border-[#F5E2DA] bg-white shadow-xl">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FBECE7] text-[#DE896A]">
              <LogOut className="h-5 w-5" />
            </div>
            <div className="space-y-1 pr-6">
              <DialogTitle className="text-base font-bold text-[#3A2A22]">
                Are you sure you want to logout?
              </DialogTitle>
              <DialogDescription className="text-xs text-[#8C7A70] leading-relaxed">
                You will be signed out of your TecQCertify Trainer session.
              </DialogDescription>
            </div>
          </div>

          <DialogFooter className="mt-6 flex flex-row items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowLogoutConfirm(false)}
              className="h-9 px-4 rounded-xl border-[#F0DED4] text-xs font-semibold text-[#6B5A52] hover:bg-[#FDF7F5] hover:text-[#3A2A22] cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleLogout}
              className="h-9 px-4 rounded-xl bg-[#DE896A] text-xs font-semibold text-white shadow-sm shadow-[#DE896A]/30 hover:bg-[#D47A5A] active:bg-[#C26D4D] cursor-pointer"
            >
              <LogOut className="mr-1.5 h-3.5 w-3.5" />
              Logout
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
