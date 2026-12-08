"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutGrid,
  BookOpen,
  Boxes,
  FileText,
  ClipboardList,
  PencilLine,
  FolderOpen,
  Layers,
  Calendar as CalendarIcon,
  UserCheck,
  Users,
  BarChart3,
  LogOut,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  MessageSquareHeart,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { toggleSidebar, setMobileDrawerOpen, setSidebarCollapsed } from "@/store/slices/uiSlice";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { logoutThunk } from "@/store/slices/authSlice";
import { Avatar, getInitials } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/checkbox";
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
      { href: "/trainer/quizzes", label: "Quizzes", icon: ClipboardList },
      { href: "/trainer/assignments", label: "Assignments", icon: PencilLine },
      { href: "/trainer/projects", label: "Projects", icon: FolderOpen },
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
      { href: "/trainer/feedback", label: "Feedback", icon: MessageSquareHeart },
    ],
  },
];

export function TrainerSidebar() {
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const isCollapsed = useAppSelector((state) => state.ui.isSidebarCollapsed);
  const isMobileOpen = useAppSelector((state) => state.ui.isMobileDrawerOpen);
  const { user, isLoggingOut } = useAppSelector((state) => state.auth);

  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [logoutAllDevices, setLogoutAllDevices] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const signingOut = isSigningOut || isLoggingOut;
  const cancelLogoutRef = useRef<HTMLButtonElement>(null);
  const asideRef = useRef<HTMLElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  const trainerName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    user?.name ||
    "Trainer";
  const trainerInitials = getInitials(trainerName);
  /** Desktop icon-rail: collapsed and not the mobile drawer. */
  const railMode = isCollapsed && !isMobileOpen;
  const trainerRole = user?.role || "TRAINER";
  const isProfileActive =
    pathname === "/trainer/profile" || pathname.startsWith("/trainer/profile/");

  const handleLogout = async () => {
    if (signingOut) return;
    setIsSigningOut(true);
    await dispatch(logoutThunk({ allDevices: logoutAllDevices, redirect: true }));
  };

  const closeMobile = useCallback(() => {
    dispatch(setMobileDrawerOpen(false));
  }, [dispatch]);

  // Tablet widths start with the compact icon-only rail; the user can still expand it.
  const tabletCheckedRef = useRef(false);
  useEffect(() => {
    if (tabletCheckedRef.current) return;
    tabletCheckedRef.current = true;
    if (window.matchMedia("(min-width: 768px) and (max-width: 1023px)").matches) {
      dispatch(setSidebarCollapsed(true));
    }
  }, [dispatch]);

  // The nav scrolls (hidden scrollbar) on short screens: keep the current page's item visible above the footer.
  useEffect(() => {
    asideRef.current
      ?.querySelector<HTMLElement>('nav [aria-current="page"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [pathname, isCollapsed, isMobileOpen]);

  useEffect(() => {
    if (!isMobileOpen) {
      if (lastFocusedRef.current) {
        lastFocusedRef.current.focus();
        lastFocusedRef.current = null;
      }
      return;
    }

    lastFocusedRef.current = document.activeElement as HTMLElement | null;
    const raf = requestAnimationFrame(() => closeBtnRef.current?.focus());

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeMobile();
        return;
      }
      if (e.key === "Tab" && asideRef.current) {
        const focusables = Array.from(
          asideRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMobileOpen, closeMobile]);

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
        ref={asideRef}
        role={isMobileOpen ? "dialog" : undefined}
        aria-modal={isMobileOpen ? true : undefined}
        aria-label={isMobileOpen ? "Trainer navigation" : undefined}
        className={cn(
          "h-dvh shrink-0 flex-col border-r border-[#E5E7EB] bg-white transition-[width,transform] duration-200 ease-out motion-reduce:transition-none z-50",
          isMobileOpen
            ? "fixed inset-y-0 left-0 flex w-[240px] max-w-[80vw] shadow-2xl translate-x-0"
            : "hidden md:flex md:static md:translate-x-0",
          isCollapsed ? "md:w-[76px]" : "md:w-[240px]"
        )}
      >
        {/* Brand Header: on desktop the logo itself is the collapse / expand control */}
        <div
          className={cn(
            "flex h-12 shrink-0 items-center px-4",
            isMobileOpen ? "justify-between" : "md:justify-start",
            railMode && "md:justify-center md:px-0"
          )}
        >
          {isMobileOpen ? (
            <>
              <Link
                href="/trainer/dashboard"
                onClick={closeMobile}
                className="flex shrink-0 items-center overflow-hidden"
                aria-label="TeqCertify – Dashboard"
              >
                <BrandLogo height={24} accent="coral" />
              </Link>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={closeMobile}
                className="flex h-9 w-9 items-center justify-center rounded-[6px] text-[#64748B] transition-colors duration-150 hover:bg-[#F4F5F7] hover:text-[#142B49] cursor-pointer"
                aria-label="Close sidebar"
              >
                <X className="h-[18px] w-[18px]" />
              </button>
            </>
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => dispatch(toggleSidebar())}
                  aria-label={railMode ? "Expand sidebar" : "Collapse sidebar"}
                  className="group relative hidden h-9 shrink-0 cursor-pointer items-center rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 md:flex"
                >
                  <BrandLogo collapsed={railMode} height={railMode ? 28 : 26} accent="coral" />
                  {/* Covers only the brand mark (left-most square), so the wordmark stays and nothing shifts. */}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute left-0 top-1/2 grid -translate-y-1/2 place-items-center rounded-[6px] bg-white text-[#64748B] opacity-0 transition-opacity duration-150 motion-reduce:transition-none",
                      "group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:none)]:opacity-100",
                      railMode ? "h-7 w-7" : "h-[26px] w-[26px]"
                    )}
                  >
                    {railMode ? (
                      <PanelLeftOpen className="h-[18px] w-[18px]" />
                    ) : (
                      <PanelLeftClose className="h-[18px] w-[18px]" />
                    )}
                  </span>
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">{railMode ? "Expand sidebar" : "Collapse sidebar"}</TooltipContent>
            </Tooltip>
          )}
        </div>

        {/* Navigation items area */}
        <nav className={cn("min-h-0 flex-1 space-y-2.5 overflow-y-auto overflow-x-hidden px-3 pb-3 pt-1 [&::-webkit-scrollbar]:hidden [scrollbar-width:none]", railMode && "md:space-y-2")}>
          {NAV_SECTIONS.map((section, idx) => (
            <div key={idx} className={cn(railMode && idx > 0 && "md:border-t md:border-[#F1F5F9] md:pt-2")}>
              {section.label && (!isCollapsed || isMobileOpen) && (
                <p className="mb-1 px-2.5 text-[10px] font-medium uppercase tracking-[0.06em] text-[#64748B]">
                  {section.label}
                </p>
              )}
              <ul className="space-y-[2px]">
                {section.items.map((item) => {
                  const isActive =
                    pathname === item.href ||
                    (item.href !== "/trainer/dashboard" && pathname.startsWith(item.href + "/"));
                  const Icon = item.icon;

                  const iconOnly = isCollapsed && !isMobileOpen;
                  const navLink = (
                      <Link
                        href={item.href}
                        onClick={closeMobile}
                        aria-current={isActive ? "page" : undefined}
                        aria-label={iconOnly ? item.label : undefined}
                        className={cn(
                          "group flex h-[34px] items-center gap-2.5 rounded-[6px] px-3 text-[12.5px] leading-4 shadow-none transition-colors duration-150 motion-reduce:transition-none",
                          railMode && "md:justify-center md:px-0",
                          isActive
                            ? "bg-primary-500 font-medium text-white shadow-glow-sm"
                            : "font-normal text-[#141413] hover:bg-primary-50 hover:text-[#141413]"
                        )}
                      >
                        <Icon className="h-[18px] w-[18px] shrink-0" />
                        {(!isCollapsed || isMobileOpen) && (
                          <span className="truncate">{item.label}</span>
                        )}
                      </Link>
                  );
                  return (
                    <li key={item.href}>
                      {iconOnly ? (
                        <Tooltip>
                          <TooltipTrigger asChild>{navLink}</TooltipTrigger>
                          <TooltipContent side="right">{item.label}</TooltipContent>
                        </Tooltip>
                      ) : (
                        navLink
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Trainer Profile Footer */}
        <div className={cn("shrink-0 px-3 pb-3 pt-2", railMode && "md:px-3")}>
          <div
            className={cn(
              "relative flex items-center gap-1.5 overflow-hidden rounded-[6px] border p-1.5 transition-colors duration-150 motion-reduce:transition-none",
              isProfileActive
                ? "border-[#F3C9BC] bg-[#FDF3F0]"
                : "border-[#E5E7EB] bg-white hover:bg-[#FDF8F6]",
              railMode && "md:flex-col md:justify-center md:gap-1.5"
            )}
          >
            {isProfileActive && (
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-[#DE896A]" />
            )}
            {(() => {
              const profileLink = (
                <Link
                  href="/trainer/profile"
                  onClick={closeMobile}
                  aria-label="Open account settings"
                  aria-current={isProfileActive ? "page" : undefined}
                  title={railMode ? "Account settings" : undefined}
                  className={cn(
                    "flex min-w-0 flex-1 items-center gap-2.5 rounded-[6px] p-1 transition-colors duration-150 motion-reduce:transition-none",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]",
                    railMode && "md:flex-none md:justify-center",
                    "bg-transparent text-[#141413]"
                  )}
                >
                  <div className="relative shrink-0">
                    <Avatar
                      initials={trainerInitials}
                      className={cn(
                        "h-8 w-8 shrink-0 text-xs font-medium",
                        railMode && isProfileActive && "ring-2 ring-[#DE896A] ring-offset-2 ring-offset-[#FDF3F0]"
                      )}
                    />
                    <span
                      className={cn(
                        "absolute bottom-0 right-0 h-2 w-2 rounded-full bg-[#10B981] ring-2",
                        isProfileActive ? "ring-[#FDF3F0]" : "ring-white"
                      )}
                    />
                  </div>
                  {!railMode && (
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "truncate text-[13px] font-medium text-[#142B49]"
                        )}
                      >
                        {trainerName}
                      </p>
                      <p
                        className={cn(
                          "truncate text-[10.5px] font-medium uppercase tracking-wide",
                          isProfileActive ? "text-[#8C4438]" : "text-[#64748B]"
                        )}
                      >
                        {trainerRole}
                      </p>
                    </div>
                  )}
                </Link>
              );

              return railMode ? (
                <Tooltip>
                  <TooltipTrigger asChild>{profileLink}</TooltipTrigger>
                  <TooltipContent side="right">Account settings</TooltipContent>
                </Tooltip>
              ) : (
                profileLink
              );
            })()}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => {
                    setLogoutAllDevices(false);
                    setShowLogoutConfirm(true);
                  }}
                  aria-label="Log out"
                  className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[#64748B] transition-colors duration-150 hover:bg-white/60 hover:text-[#8C4438] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]"
                >
                  <LogOut className="h-[18px] w-[18px] shrink-0" />
                </button>
              </TooltipTrigger>
              <TooltipContent side={railMode ? "right" : "top"}>Log out</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </aside>

      {/* Log out Confirmation Dialog */}
      <Dialog
        open={showLogoutConfirm}
        onOpenChange={(open) => {
          if (!signingOut) {
            setShowLogoutConfirm(open);
            if (!open) setLogoutAllDevices(false);
          }
        }}
      >
        <DialogContent
          className="max-w-[calc(100%-2rem)] sm:max-w-[440px] p-0 overflow-hidden"
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            cancelLogoutRef.current?.focus();
          }}
          onEscapeKeyDown={(e) => {
            if (signingOut) e.preventDefault();
          }}
          onPointerDownOutside={(e) => {
            if (signingOut) e.preventDefault();
          }}
        >
          <div className="px-5 pt-5 pb-4 sm:px-6 sm:pt-6">
            <div className="flex items-start gap-3.5 pr-7">
              <div
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FDF3F0] text-[#DE896A] ring-1 ring-[#F3C9BC]/70"
              >
                <LogOut className="h-[18px] w-[18px]" />
              </div>
              <div className="min-w-0 flex-1">
                <DialogTitle className="text-[16px] font-semibold leading-6 text-[#142B49]">
                  Log out of TeqCertify?
                </DialogTitle>
                <DialogDescription className="mt-1 text-[13px] leading-5 text-[#64748B]">
                  You&apos;ll be signed out of the Trainer portal on this device.
                </DialogDescription>
              </div>
            </div>

            {/* Active user summary chip */}
            <div className="mt-4 flex items-center gap-3 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2.5">
              <Avatar
                initials={trainerInitials}
                className="h-8 w-8 shrink-0 text-xs font-semibold"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium leading-4 text-[#142B49]">
                  {trainerName}
                </p>
                {user?.email && (
                  <p className="mt-0.5 truncate text-[12px] leading-4 text-[#64748B]">
                    {user.email}
                  </p>
                )}
              </div>
            </div>

            {/* Optional all-devices session sign-out */}
            <div className="mt-3.5 flex items-start gap-2.5 px-0.5">
              <Checkbox
                id="logout-all-devices"
                checked={logoutAllDevices}
                onCheckedChange={(checked) => setLogoutAllDevices(checked)}
                disabled={signingOut}
                className="mt-0.5"
              />
              <label
                htmlFor="logout-all-devices"
                className={cn(
                  "text-[13px] leading-5 text-[#475569] select-none",
                  signingOut ? "cursor-not-allowed opacity-60" : "cursor-pointer"
                )}
              >
                Also sign out of my other devices
              </label>
            </div>
          </div>

          <DialogFooter className="bg-[#F8FAFC]/70">
            <Button
              ref={cancelLogoutRef}
              type="button"
              variant="outline"
              disabled={signingOut}
              onClick={() => {
                setShowLogoutConfirm(false);
                setLogoutAllDevices(false);
              }}
              className="h-10 px-4 text-[13px] sm:h-9"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={signingOut}
              onClick={handleLogout}
              className="h-10 bg-[#DE896A] px-4 text-[13px] text-white hover:bg-[#c97658] focus-visible:ring-[#DE896A] sm:h-9"
            >
              {signingOut ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <LogOut className="mr-1.5 h-3.5 w-3.5" />
              )}
              {signingOut ? "Signing out…" : "Log out"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
