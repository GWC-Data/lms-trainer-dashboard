"use client";

import React, { useState } from "react";
import { Monitor, Network, User } from "lucide-react";
import { useAppSelector } from "@/store/hooks";
import { Avatar, getInitials } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/layouts/PageHeader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ActiveSessionsPanel,
  ChangePasswordForm,
  useAccountSessions,
} from "@/components/account/AccountSecurity";

import { MyHierarchy } from "@/components/account/MyHierarchy";

type SettingsTab = "profile" | "hierarchy" | "sessions";

export default function TrainerProfilePage() {
  const { user } = useAppSelector((state) => state.auth);
  const [tab, setTab] = useState<SettingsTab>("profile");
  const { sessions, limit, loading, error, reload } = useAccountSessions();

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
    { label: "Full name", value: fullName },
    { label: "Email address", value: email },
    { label: "Assigned role", value: role },
    { label: "Assigned institution", value: institutions },
  ];

  return (
    <div className="flex flex-col gap-3.5">
      <PageHeader title="Account Settings" />

      {/* Unified Profile Identity Card */}
      <section
        aria-label="Account overview"
        className="shrink-0 rounded-[8px] border border-[#E5E7EB] bg-white p-4"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            <Avatar
              initials={getInitials(fullName)}
              src={typeof photoSrc === "string" && photoSrc ? photoSrc : undefined}
              className="h-11 w-11 bg-[#FDF3F0] text-[16px] font-semibold text-[#8C4438]"
            />
            <div className="min-w-0">
              <h2 className="break-words text-[17px] font-semibold leading-[24px] text-[#142B49]">
                {fullName}
              </h2>
              <p className="break-all text-[13px] font-normal leading-[18px] text-[#64748B]">
                {email}
              </p>
            </div>
          </div>

          <Badge
            tone="orange"
            className="inline-flex h-[22px] w-fit shrink-0 items-center rounded-[6px] border-transparent bg-[#FDF3F0] px-2.5 text-[12px] font-medium leading-4 text-[#8C4438]"
          >
            {role}
          </Badge>
        </div>
      </section>

      {/* Tabbed Settings Content Container */}
      <section className="flex flex-col overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white">
        <Tabs value={tab} onValueChange={(next) => setTab(next as SettingsTab)} className="flex flex-col">
          <TabsList
            aria-label="Account settings sections"
            className="shrink-0 border-b border-[#E5E7EB] px-3 [&::-webkit-scrollbar]:hidden [scrollbar-width:none]"
          >
            <TabsTrigger
              value="profile"
              className="h-10 gap-1.5 px-3.5 py-0 text-[13px] font-medium duration-150 data-[state=active]:border-[#DE896A] data-[state=active]:text-[#8C4438]"
            >
              <User className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Profile</span>
            </TabsTrigger>

            <TabsTrigger
              value="hierarchy"
              className="h-10 gap-1.5 px-3.5 py-0 text-[13px] font-medium duration-150 data-[state=active]:border-[#DE896A] data-[state=active]:text-[#8C4438]"
            >
              <Network className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Hierarchy</span>
            </TabsTrigger>

            <TabsTrigger
              value="sessions"
              className="h-10 gap-1.5 px-3.5 py-0 text-[13px] font-medium duration-150 data-[state=active]:border-[#DE896A] data-[state=active]:text-[#8C4438]"
            >
              <Monitor className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Sessions</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="profile" className="mt-0 animate-in fade-in-0 p-4 duration-200 motion-reduce:animate-none sm:p-5">
            <div>
              <h2 className="text-[16px] font-semibold leading-[22px] text-[#142B49]">
                Profile details
              </h2>
              <p className="mt-0.5 text-[12.5px] font-normal text-[#64748B]">
                Account identity details are managed by your administrator and are read-only.
              </p>
            </div>

            <dl className="mt-3 grid grid-cols-1 gap-x-10 border-t border-[#F1F5F9] sm:grid-cols-2">
              {profileRows.map((item) => (
                <div
                  key={item.label}
                  className="flex min-w-0 flex-col gap-1 border-b border-[#F1F5F9] py-3.5"
                >
                  <dt className="text-[12px] font-medium text-[#64748B]">
                    {item.label}
                  </dt>
                  <dd className="min-w-0 break-words text-[13px] font-medium text-[#142B49]">
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>

            {/* Change password lives below the profile details, separated by a divider */}
            <div className="mt-5 border-t border-[#E5E7EB] pt-5">
              <ChangePasswordForm onPasswordUpdated={() => void reload()} />
            </div>
          </TabsContent>

          <TabsContent value="hierarchy" className="mt-0 animate-in fade-in-0 p-4 duration-200 motion-reduce:animate-none sm:p-5">
            <MyHierarchy trainerName={fullName} />
          </TabsContent>

          <TabsContent value="sessions" className="mt-0 animate-in fade-in-0 duration-200 motion-reduce:animate-none">
            <ActiveSessionsPanel
              sessions={sessions}
              limit={limit}
              loading={loading}
              error={error}
              onRefresh={() => void reload()}
            />
          </TabsContent>
        </Tabs>
      </section>
    </div>
  );
}
