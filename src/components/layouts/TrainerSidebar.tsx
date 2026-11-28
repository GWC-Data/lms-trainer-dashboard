"use client";

import React, { useState } from "react";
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
  MessageSquareHeart,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { BrandLogo } from "@/components/brand/BrandLogo";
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
      { href: "/trainer/feedback", label: "Support & feedback", icon: MessageSquareHeart },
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
          "h-screen shrink-0 flex-col border-r border-[#F2DED2] bg-white transition-[width,transform] duration-200 ease-out motion-reduce:transition-none z-50",
          isMobileOpen
            ? "fixed inset-y-0 left-0 flex w-64 max-w-[80vw] shadow-2xl translate-x-0"
            : "hidden md:flex md:static md:translate-x-0",
          isCollapsed ? "md:w-16" : "md:w-64"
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
            title="TeqCertify" aria-label="TeqCertify – Dashboard"
          >
            <BrandLogo collapsed={isCollapsed && !isMobileOpen} height={30} />
          </Link>

          {/* Close button for mobile drawer */}
          <button
            onClick={closeMobile}
            className="flex h-7.5 w-7.5 items-center justify-center rounded-lg text-[#B7A79D] hover:bg-[#FFF1E8] hover:text-[#EA590A] md:hidden cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation items area */}
        <nav className="flex-1 min-h-0 overflow-y-auto [&::-webkit-scrollbar]:hidden px-3 py-2">
          {NAV_SECTIONS.map((section, idx) => (
            <div key={idx} className={cn(idx > 0 && isCollapsed && "md:mt-3")}>
              {section.label && (!isCollapsed || isMobileOpen) && (
                <p className="mt-[18px] mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 [@media(max-height:800px)]:mt-2.5">
                  {section.label}
                </p>
              )}
              <ul className="space-y-2 [@media(max-height:800px)]:space-y-1">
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
                          "group flex items-center gap-3 h-10 px-3 rounded-xl text-[15px] font-medium transition-all duration-150 [@media(max-height:800px)]:h-8",
                          isCollapsed && !isMobileOpen && "md:justify-center md:px-0",
                          isActive
                            ? "bg-[linear-gradient(135deg,#F36B16_0%,#E85D0B_100%)] text-white font-semibold shadow-[0_2px_8px_rgba(243,107,22,0.22)]"
                            : "text-[#172B45]/85 hover:bg-[#FFF1E8] hover:text-[#F36B16]"
                        )}
                        title={isCollapsed ? item.label : undefined}
                      >
                        <Icon className="h-5 w-5 shrink-0" />
                        {(!isCollapsed || isMobileOpen) && (
                          <span className="truncate">{item.label}</span>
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
        <div
          className={cn(
            "shrink-0 border-t border-[#F5E2DA] px-3 pb-3 pt-2",
            isCollapsed && !isMobileOpen && "md:px-1.5"
          )}
        >
          <div
            className={cn(
              "flex items-center gap-3 rounded-xl border border-[#F5E2DA] bg-[#FFFBF9] p-2.5 transition-all shadow-xs",
              isCollapsed && !isMobileOpen && "md:flex-col md:gap-2 md:justify-center md:p-1.5"
            )}
          >
            <div className="relative shrink-0">
              <Avatar initials={trainerInitials} className="h-9 w-9 shrink-0 rounded-full text-xs font-bold" />
              <span className="absolute bottom-0 right-0 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white" />
            </div>
            {(!isCollapsed || isMobileOpen) && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[#3A2A22]">{trainerName}</p>
                <p className="truncate text-xs text-gray-500">{trainerRole}</p>
              </div>
            )}
            <button
              onClick={() => setShowLogoutConfirm(true)}
              title="Log out"
              aria-label="Log out"
              className="flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-lg text-[#B7A79D] hover:bg-[#FFF1E8] hover:text-[#EA590A] transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4 shrink-0" />
            </button>
          </div>

          {/* Desktop collapse toggle button */}
          <button
            onClick={() => dispatch(toggleSidebar())}
            className={cn(
              "mt-2 hidden md:flex h-8 w-full items-center gap-2 px-3 text-xs text-gray-500 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer",
              isCollapsed && "md:justify-center md:px-0"
            )}
          >
            {isCollapsed ? <ChevronRight className="h-4 w-4 shrink-0" /> : <ChevronLeft className="h-4 w-4 shrink-0" />}
            {!isCollapsed && <span>Collapse Sidebar</span>}
          </button>
        </div>
      </aside>

      {/* Logout Confirmation Dialog */}
      <Dialog open={showLogoutConfirm} onOpenChange={setShowLogoutConfirm}>
        <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-[420px] p-6 rounded-2xl border border-border bg-card shadow-xl">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <LogOut className="h-5 w-5" />
            </div>
            <div className="space-y-1 pr-6">
              <DialogTitle className="text-base font-bold text-foreground">
                Are you sure you want to logout?
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground leading-relaxed">
                You will be signed out of your TeqCertify Trainer session.
              </DialogDescription>
            </div>
          </div>

          <div className="mt-6 flex flex-row items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowLogoutConfirm(false)}
              className="h-9 px-4 rounded-xl text-xs font-semibold text-foreground hover:bg-muted"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleLogout}
              className="h-9 px-4 rounded-xl bg-primary text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary/90"
            >
              <LogOut className="mr-1.5 h-3.5 w-3.5" />
              Logout
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
