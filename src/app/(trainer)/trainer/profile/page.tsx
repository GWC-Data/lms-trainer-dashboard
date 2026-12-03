"use client";

import React, { useState, type ComponentType } from "react";
import { Building2, Lock, Mail, Monitor, Network, User, UserCog } from "lucide-react";
import { useAppSelector } from "@/store/hooks";
import { Avatar, getInitials } from "@/components/ui/Avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useElementWidth } from "@/hooks/useElementWidth";
import { cn } from "@/lib/utils";
import {
  ActiveSessionsPanel,
  ChangePasswordForm,
  useAccountSessions,
} from "@/components/account/AccountSecurity";

import { MyHierarchy } from "@/components/account/MyHierarchy";

type SettingsTab = "profile" | "hierarchy" | "sessions";
type IconType = ComponentType<{ className?: string }>;

const NAV: Array<{ id: SettingsTab; label: string; hint: string; icon: IconType }> = [
  { id: "profile", label: "Profile", hint: "Identity and password", icon: User },
  { id: "hierarchy", label: "Hierarchy", hint: "Where you sit", icon: Network },
  { id: "sessions", label: "Sessions", hint: "Signed-in devices", icon: Monitor },
];

/** Content width (main area after the sidebar) from which the settings navigation moves to a side rail. */
const SIDE_NAV_FROM = 840;
const ITEM_H = 56;
const ITEM_GAP = 4;

/** Decorative cover: lightweight SVG flowing lines on a quiet brand-tinted band. */
function CoverArt() {
  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden bg-[#FFF7F4]">
      <svg viewBox="0 0 800 96" preserveAspectRatio="none" className="h-full w-full">
        <defs>
          <pattern id="cover-dots" width="14" height="14" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="1" fill="#DE896A" fillOpacity="0.18" />
          </pattern>
        </defs>
        <rect width="800" height="96" fill="url(#cover-dots)" />
        <path d="M0 72 C 110 18, 230 112, 380 56 S 640 6, 800 52" fill="none" stroke="#DE896A" strokeOpacity="0.38" strokeWidth="1.25" />
        <path d="M0 84 C 130 40, 260 110, 410 70 S 660 24, 800 70" fill="none" stroke="#DE896A" strokeOpacity="0.24" strokeWidth="1.25" />
        <path d="M0 58 C 90 8, 250 96, 360 40 S 620 -4, 800 34" fill="none" stroke="#8C4438" strokeOpacity="0.14" strokeWidth="1" />
      </svg>
    </div>
  );
}

function InfoRow({ icon: Icon, label, children }: { icon: IconType; label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[20px_minmax(0,1fr)] gap-x-3 py-3 sm:grid-cols-[20px_168px_minmax(0,1fr)]">
      <Icon className="mt-0.5 h-4 w-4 text-[#64748B]" aria-hidden="true" />
      <dt className="text-[13px] font-medium leading-5 text-[#64748B] max-sm:col-start-2">{label}</dt>
      <dd className="min-w-0 break-words text-[14px] font-medium leading-5 text-[#142B49] [overflow-wrap:anywhere] max-sm:col-start-2">
        {children}
      </dd>
    </div>
  );
}

export default function TrainerProfilePage() {
  const { user } = useAppSelector((state) => state.auth);
  const [tab, setTab] = useState<SettingsTab>("profile");
  const { sessions, limit, loading, error, reload } = useAccountSessions();
  const [rootRef, width] = useElementWidth<HTMLDivElement>();
  const sideNav = width >= SIDE_NAV_FROM;

  const fullName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    user?.fullName ||
    user?.name ||
    "Trainer";
  const email = user?.email || "—";
  const role = user?.role || "TRAINER";
  const institutions =
    user?.institutions?.map((item) => item.name).join(", ") ||
    user?.organizations?.map((item) => item.name).join(", ") ||
    "No institution assigned";
  const photoSrc = (user as { profilePhotoPath?: string } | null | undefined)?.profilePhotoPath;

  const profileRows = [
    { label: "Full name", value: fullName, icon: User },
    { label: "Email address", value: email, icon: Mail },
    { label: "Assigned role", value: role, icon: UserCog },
    { label: "Assigned institution", value: institutions, icon: Building2 },
  ];

  const activeIndex = Math.max(0, NAV.findIndex((n) => n.id === tab));

  return (
    <div ref={rootRef} className="flex min-w-0 flex-col gap-3 sm:gap-4">
      <h1 className="page-title sr-only">Account Settings</h1>

      {/* Account cover + identity */}
      <section aria-label="Account overview" className="form-enter min-w-0 overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white">
        <div className="relative h-16 sm:h-20">
          <CoverArt />
        </div>
        <div className="flex flex-col gap-3 px-4 pb-4 sm:flex-row sm:items-end sm:gap-4 sm:px-5">
          <Avatar
            initials={getInitials(fullName)}
            src={typeof photoSrc === "string" && photoSrc ? photoSrc : undefined}
            className="-mt-8 h-16 w-16 shrink-0 bg-[#FDF3F0] text-[20px] font-semibold text-[#8C4438] ring-4 ring-white sm:-mt-10 sm:h-20 sm:w-20 sm:text-[24px]"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-medium uppercase leading-4 tracking-[0.06em] text-[#8C4438]">Account settings</p>
            <h2 className="break-words text-[22px] font-semibold leading-8 tracking-tight text-[#142B49] [overflow-wrap:anywhere] sm:text-[24px]">
              {fullName}
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] leading-5 text-[#64748B]">
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-all">{email}</span>
              </span>
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{institutions}</span>
              </span>
            </p>
          </div>
          <span className="inline-flex h-6 w-fit shrink-0 items-center rounded-[6px] bg-[#FDF3F0] px-2.5 text-[12px] font-medium text-[#8C4438] sm:mb-1">
            {role}
          </span>
        </div>
      </section>

      <Tabs
        value={tab}
        onValueChange={(next) => setTab(next as SettingsTab)}
        orientation={sideNav ? "vertical" : "horizontal"}
        className={cn("grid min-w-0 items-start gap-3 sm:gap-4", sideNav ? "grid-cols-[232px_minmax(0,1fr)]" : "grid-cols-1")}
      >
        {/* Secondary navigation: side rail on wide content, scrollable tab bar otherwise */}
        <div className="form-enter min-w-0 [animation-delay:50ms]">
          {sideNav ? (
            <TabsList
              aria-label="Account settings sections"
              className="relative flex-col items-stretch gap-1 overflow-visible rounded-[8px] border border-[#E5E7EB] bg-white p-1.5"
              style={{ gap: ITEM_GAP }}
            >
              <span
                aria-hidden="true"
                className="absolute left-1.5 right-1.5 top-1.5 rounded-[6px] bg-[#FDF3F0] transition-transform duration-200 ease-out motion-reduce:transition-none"
                style={{ height: ITEM_H, transform: `translateY(${activeIndex * (ITEM_H + ITEM_GAP)}px)` }}
              />
              {NAV.map(({ id, label, hint, icon: Icon }) => (
                <TabsTrigger
                  key={id}
                  value={id}
                  className="relative z-10 h-14 w-full justify-start gap-3 rounded-[6px] border-0 px-3 py-0 text-left hover:bg-transparent focus-visible:ring-2 focus-visible:ring-[#DE896A]/60 data-[state=active]:text-[#8C4438]"
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block text-[14px] font-semibold leading-5">{label}</span>
                    <span className="block truncate text-[12px] font-normal leading-4 text-[#64748B]">{hint}</span>
                  </span>
                </TabsTrigger>
              ))}
            </TabsList>
          ) : (
            <TabsList
              aria-label="Account settings sections"
              className="gap-1 rounded-[8px] border border-[#E5E7EB] bg-white px-1.5 [&::-webkit-scrollbar]:hidden [scrollbar-width:none]"
            >
              {NAV.map(({ id, label, icon: Icon }) => (
                <TabsTrigger
                  key={id}
                  value={id}
                  className="h-11 flex-1 gap-2 rounded-none px-4 py-0 text-[14px] font-medium hover:bg-transparent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#DE896A]/60 data-[state=active]:border-[#DE896A] data-[state=active]:text-[#8C4438]"
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          )}
        </div>

        <div className="form-enter min-w-0 overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white [animation-delay:90ms]">
          <TabsContent value="profile" className="tab-fade mt-0 p-4 sm:p-5">
            <h2 className="text-[16px] font-semibold leading-6 text-[#142B49]">Profile information</h2>
            <p className="mt-1 flex items-start gap-2 rounded-[6px] bg-[#F8FAFC] px-3 py-2 text-[13px] leading-5 text-[#475569]">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Account identity details are managed by your administrator and are read-only.
            </p>

            <dl className="mt-1 divide-y divide-[#F1F5F9]">
              {profileRows.map((item) => (
                <InfoRow key={item.label} icon={item.icon} label={item.label}>
                  {item.value}
                </InfoRow>
              ))}
            </dl>

            <div className="mt-4 border-t border-[#E5E7EB] pt-5">
              <ChangePasswordForm onPasswordUpdated={() => void reload()} />
            </div>
          </TabsContent>

          <TabsContent value="hierarchy" className="tab-fade mt-0 p-4 sm:p-5">
            <MyHierarchy trainerName={fullName} />
          </TabsContent>

          <TabsContent value="sessions" className="tab-fade mt-0">
            <ActiveSessionsPanel
              sessions={sessions}
              limit={limit}
              loading={loading}
              error={error}
              onRefresh={() => void reload()}
            />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
