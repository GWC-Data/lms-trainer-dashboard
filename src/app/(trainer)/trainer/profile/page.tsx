"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronRight, KeyRound, Lock, Monitor, Network, User, UserCog } from "lucide-react";
import { toast } from "sonner";
import { useAppSelector } from "@/store/hooks";
import { Avatar, getInitials } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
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

const TABS: Array<{ id: SettingsTab; label: string; icon: typeof User }> = [
  { id: "profile", label: "Profile", icon: User },
  { id: "hierarchy", label: "Hierarchy", icon: Network },
  { id: "sessions", label: "Sessions", icon: Monitor },
];

/** Below this main-content width a settings action row stacks: the button moves under its description. */
const ACTION_ROW_STACK_BELOW = 560;

const CARD = "min-w-0 rounded-[8px] border border-[#E5E7EB] bg-white";

function InfoField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[12px] font-medium leading-4 text-[#64748B]">{label}</dt>
      <dd className="mt-1 break-words text-[14px] font-normal leading-5 text-[#142B49] [overflow-wrap:anywhere]">
        {children}
      </dd>
    </div>
  );
}

/** Icon, title, supporting text and the action. On narrow panels the action drops below the text. */
function ActionRow({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  stacked,
  trailingChevron,
  haspopup,
}: {
  icon: typeof User;
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
  stacked: boolean;
  trailingChevron?: boolean;
  haspopup?: boolean;
}) {
  return (
    <div className={cn("flex gap-3 py-3.5 first:pt-0 last:pb-0", stacked ? "flex-col" : "items-center gap-4")}>
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-[#F8FAFC] text-[#475569] ring-1 ring-[#E5E7EB]">
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[14px] font-medium leading-5 text-[#142B49]">{title}</p>
          <p className="text-[13px] leading-5 text-[#64748B]">{description}</p>
        </div>
      </div>
      <Button
        type="button"
        variant="outline"
        onClick={onAction}
        aria-haspopup={haspopup ? "dialog" : undefined}
        className={cn(
          "h-9 shrink-0 gap-1 rounded-[6px] px-3.5 text-[13px] font-medium transition-[background-color,transform] duration-150 active:translate-y-px",
          stacked && "min-h-11 w-full sm:min-h-9 sm:w-auto sm:self-start"
        )}
      >
        {actionLabel}
        {trailingChevron && <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />}
      </Button>
    </div>
  );
}

export default function TrainerProfilePage() {
  const { user } = useAppSelector((state) => state.auth);
  const [tab, setTab] = useState<SettingsTab>("profile");
  const { sessions, limit, loading, error, reload } = useAccountSessions();
  const [rootRef, width] = useElementWidth<HTMLDivElement>();
  const stacked = width < ACTION_ROW_STACK_BELOW;

  // Password dialog. The form reports whether it holds typed values / is submitting so that closing it is safe.
  const [pwOpen, setPwOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const pwStateRef = useRef({ dirty: false, saving: false });
  const onPwState = useCallback((next: { dirty: boolean; saving: boolean }) => {
    pwStateRef.current = next;
  }, []);
  const requestClosePassword = useCallback(() => {
    const { dirty, saving } = pwStateRef.current;
    if (saving) return; // never close (and risk a duplicate submit) mid-request
    if (dirty) setDiscardOpen(true);
    else setPwOpen(false);
  }, []);

  // Animated active underline: measured from the active trigger so it works for any label width.
  const listRef = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState<{ left: number; width: number } | null>(null);
  const measure = useCallback(() => {
    const active = listRef.current?.querySelector<HTMLElement>('[data-state="active"]');
    if (active) setBar({ left: active.offsetLeft, width: active.offsetWidth });
  }, []);
  useLayoutEffect(measure, [tab, width, measure]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>('[data-state="active"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [tab]);

  const fullName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    user?.fullName ||
    user?.name ||
    "Trainer";
  const email = user?.email || "—";
  const role = user?.role || "TRAINER";
  const institutionNames = (
    user?.institutions?.length ? user.institutions : user?.organizations ?? []
  ).map((item) => item.name);
  const photoSrc = (user as { profilePhotoPath?: string } | null | undefined)?.profilePhotoPath;
  const avatarSrc = typeof photoSrc === "string" && photoSrc ? photoSrc : undefined;

  return (
    <div ref={rootRef} className="mx-auto flex w-full min-w-0 max-w-[1200px] flex-col gap-4">
      {/* One page container: heading, navigation and every tab share this width and alignment */}
      <header className="form-enter">
        <h1 className="text-[24px] font-semibold leading-8 text-[#142B49]">Account Settings</h1>
        <p className="mt-0.5 text-[14px] leading-5 text-[#64748B]">
          Manage your profile, organisation context and sign-in security.
        </p>
      </header>

      <Tabs value={tab} onValueChange={(next) => setTab(next as SettingsTab)} className="flex min-w-0 flex-col gap-4">
        <TabsList
          ref={listRef}
          aria-label="Account settings sections"
          className="relative h-auto gap-1 border-b border-[#D9DEE5] bg-transparent p-0 [&::-webkit-scrollbar]:hidden [scrollbar-width:none]"
        >
          {TABS.map(({ id, label, icon: Icon }) => (
            <TabsTrigger
              key={id}
              value={id}
              className="group h-11 gap-2 rounded-none border-0 bg-transparent px-3.5 py-0 text-[14px] font-medium text-[#64748B] shadow-none hover:text-[#142B49] focus-visible:bg-[#FDF3F0]/70 focus-visible:ring-0 data-[state=active]:bg-transparent data-[state=active]:text-[#8C4438]"
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="underline-offset-[6px] group-focus-visible:underline">{label}</span>
            </TabsTrigger>
          ))}
          {bar && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-0 h-0.5 rounded-full bg-[#DE896A] transition-[transform,width] duration-200 ease-out motion-reduce:transition-none"
              style={{ width: bar.width, transform: `translateX(${bar.left}px)` }}
            />
          )}
        </TabsList>

        <TabsContent value="profile" className="tab-fade mt-0">
          <div className={cn(CARD, "divide-y divide-[#E5E7EB]")}>
            {/* Identity: avatar, name and role in one composition with the administrator notice */}
            <section
              aria-label="Account overview"
              className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:p-5"
            >
              <div className="flex min-w-0 items-center gap-4">
                <Avatar
                  initials={getInitials(fullName)}
                  src={avatarSrc}
                  className="h-14 w-14 shrink-0 bg-[#FDF3F0] text-[19px] font-semibold text-[#8C4438] sm:h-16 sm:w-16 sm:text-[22px]"
                />
                <div className="min-w-0">
                  <h2 className="break-words text-[20px] font-semibold leading-7 text-[#142B49] [overflow-wrap:anywhere] sm:text-[22px] sm:leading-8">
                    {fullName}
                  </h2>
                  <span className="mt-0.5 inline-flex h-5 items-center gap-1 rounded-[6px] bg-[#FDF3F0] px-2 text-[12px] font-medium text-[#8C4438]">
                    <UserCog className="h-3.5 w-3.5" aria-hidden="true" />
                    {role}
                  </span>
                </div>
              </div>
              <p className="flex items-start gap-1.5 text-[12px] leading-[18px] text-[#64748B] sm:max-w-[280px]">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Account details are managed by your administrator and are read-only.
              </p>
            </section>

            <section aria-label="Account information" className="p-4 sm:p-5">
              <dl className="grid gap-x-8 gap-y-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr))]">
                <InfoField label="Email address">{email}</InfoField>
                <InfoField label={institutionNames.length > 1 ? "Assigned institutions" : "Assigned institution"}>
                  {institutionNames.length > 1 ? (
                    <ul className="space-y-0.5">
                      {institutionNames.map((name) => (
                        <li key={name}>{name}</li>
                      ))}
                    </ul>
                  ) : (
                    institutionNames[0] ?? "No institution assigned"
                  )}
                </InfoField>
              </dl>
            </section>

            <section aria-labelledby="security-heading" className="p-4 sm:p-5">
              <h2 id="security-heading" className="mb-3.5 text-[16px] font-semibold leading-6 text-[#142B49]">
                Security &amp; access
              </h2>
              <div className="divide-y divide-[#F1F5F9]">
                <ActionRow
                  icon={KeyRound}
                  title="Password"
                  description="Choose a strong password that you do not use anywhere else."
                  actionLabel="Change password"
                  onAction={() => setPwOpen(true)}
                  stacked={stacked}
                  haspopup
                />
                <ActionRow
                  icon={Monitor}
                  title="Devices and sessions"
                  description="See where you are signed in and sign out of devices."
                  actionLabel="View sessions"
                  onAction={() => setTab("sessions")}
                  stacked={stacked}
                  trailingChevron
                />
              </div>
            </section>
          </div>
        </TabsContent>

        <TabsContent value="hierarchy" className="tab-fade mt-0">
          <MyHierarchy trainerName={fullName} photoSrc={avatarSrc} />
        </TabsContent>

        <TabsContent value="sessions" className="tab-fade mt-0">
          <div className={cn(CARD, "overflow-hidden")}>
            <ActiveSessionsPanel
              sessions={sessions}
              limit={limit}
              loading={loading}
              error={error}
              onRefresh={() => void reload()}
            />
          </div>
        </TabsContent>
      </Tabs>

      {/* Change password: a dialog on desktop, a bottom sheet on phones. Closing it unmounts the form and clears every value. */}
      <Dialog open={pwOpen} onOpenChange={(next) => (next ? setPwOpen(true) : requestClosePassword())}>
        <DialogContent
          className="max-w-[480px] max-sm:bottom-0 max-sm:left-0 max-sm:top-auto max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none"
        >
          <DialogHeader>
            <DialogTitle>Change password</DialogTitle>
            <DialogDescription>Enter your current password, then choose a new one.</DialogDescription>
          </DialogHeader>
          <ChangePasswordForm
            onStateChange={onPwState}
            onCancel={requestClosePassword}
            onPasswordUpdated={() => void reload()}
            onSuccess={(message) => {
              pwStateRef.current = { dirty: false, saving: false };
              setPwOpen(false);
              toast.success(message);
            }}
          />
        </DialogContent>
      </Dialog>

      {/* The shared Radix confirm dialog stacks on the password dialog, so only one focus trap is ever active. */}
      <ConfirmDialog
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        title="Discard password changes?"
        description="The values you typed will be cleared and your password will not change."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        variant="destructive"
        onConfirm={() => {
          pwStateRef.current = { dirty: false, saving: false };
          setDiscardOpen(false);
          setPwOpen(false);
        }}
      />
    </div>
  );
}
