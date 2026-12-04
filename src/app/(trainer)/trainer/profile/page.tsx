"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronRight, KeyRound, Lock, Monitor, Network, User } from "lucide-react";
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
      <dd className="mt-1 break-words text-[14px] font-medium leading-5 text-[#1F2937] [overflow-wrap:anywhere]">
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
  tone = "neutral",
}: {
  icon: typeof User;
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
  stacked: boolean;
  trailingChevron?: boolean;
  haspopup?: boolean;
  tone?: "brand" | "neutral";
}) {
  return (
    <div className={cn("flex gap-3 py-3.5 first:pt-0 last:pb-0", stacked ? "flex-col" : "items-center gap-4")}>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px]",
            tone === "brand" ? "bg-[#FDF3F0] text-[#DE896A]" : "bg-[#F1F5F9] text-[#64748B]"
          )}
        >
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[14px] font-semibold leading-5 text-[#1F2937]">{title}</p>
          <p className="text-[12.5px] leading-[18px] text-[#64748B]">{description}</p>
        </div>
      </div>
      <Button
        type="button"
        variant="outline"
        onClick={onAction}
        aria-haspopup={haspopup ? "dialog" : undefined}
        className={cn(
          "h-9 shrink-0 gap-1 rounded-[6px] bg-white px-3.5 text-[13px] font-medium transition-[background-color,transform] duration-150 active:translate-y-px",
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
  const wide = width >= 860;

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
    <div ref={rootRef} className="mx-auto flex w-full min-w-0 max-w-[1200px] flex-col gap-4 rounded-[12px] bg-[#F7F8FA] p-3 sm:p-5">
      {/* One page container: heading, navigation and every tab share this width and alignment */}
      <header className="form-enter">
        <h1 className="text-[24px] font-semibold leading-8 text-[#1F2937]">Account Settings</h1>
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
              className="h-11 gap-2 rounded-none border-0 bg-transparent px-3.5 py-0 text-[14px] font-medium text-[#64748B] shadow-none hover:text-[#142B49] focus-visible:bg-[#FDF3F0]/70 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#DE896A] data-[state=active]:bg-transparent data-[state=active]:text-[#8C4438]"
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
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
          <div
            className={cn(
              "grid items-stretch gap-4 sm:gap-5",
              wide ? "grid-cols-[minmax(0,1fr)_minmax(0,2fr)]" : "grid-cols-1"
            )}
          >
            {/* Identity card */}
            <section aria-label="Profile" className={cn(CARD, "flex flex-col p-5")}>
              <div className="flex flex-col items-center px-1 pt-4 text-center">
                <Avatar
                  initials={getInitials(fullName)}
                  src={avatarSrc}
                  className="h-[80px] w-[80px] shrink-0 bg-[#FDEEE8] text-[28px] font-semibold text-[#D9694A]"
                />
                <h2 className="mt-4 max-w-full break-words text-[20px] font-semibold leading-7 text-[#1F2937] [overflow-wrap:anywhere]">
                  {fullName}
                </h2>
                <span className="mt-3 inline-flex h-6 items-center rounded-[4px] bg-[#FDEEE8] px-2.5 text-[12px] font-medium uppercase tracking-wide text-[#C4553A]">
                  {role}
                </span>
              </div>
              <dl className="mt-6 min-w-0 space-y-4 border-t border-[#E5E7EB] pt-5">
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
                <InfoField label="Email address">{email}</InfoField>
              </dl>
            </section>

            <div className="flex min-w-0 flex-col gap-4">
              <section aria-labelledby="account-info-heading" className={cn(CARD, "p-5")}>
                <div className="flex items-center justify-between gap-3">
                  <h2 id="account-info-heading" className="text-[16px] font-semibold leading-6 text-[#1F2937]">
                    Account information
                  </h2>
                  <span className="shrink-0 rounded-[4px] bg-[#F1F5F9] px-2 py-1 text-[12px] font-medium leading-4 text-[#64748B]">
                    Read-only
                  </span>
                </div>
                <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-4 min-[480px]:grid-cols-2">
                  <InfoField label="Full name">{fullName}</InfoField>
                  <InfoField label="Account role">{role.charAt(0) + role.slice(1).toLowerCase()}</InfoField>
                </dl>
                <p className="mt-4 rounded-[6px] bg-[#F8FAFC] px-3.5 py-2.5 text-[13px] leading-5 text-[#64748B]">
                  Account details are managed by your administrator.
                </p>
              </section>

              <section aria-labelledby="security-heading" className={cn(CARD, "p-5")}>
                <h2 id="security-heading" className="mb-4 text-[16px] font-semibold leading-6 text-[#1F2937]">
                  Security &amp; access
                </h2>
                <div className="divide-y divide-[#EEF0F3]">
                  <ActionRow
                    icon={KeyRound}
                    tone="brand"
                    title="Password"
                    description="Manage your account password"
                    actionLabel="Change password"
                    onAction={() => setPwOpen(true)}
                    stacked={stacked}
                    haspopup
                  />
                  <ActionRow
                    icon={Monitor}
                    title="Devices and sessions"
                    description="Manage your signed-in devices"
                    actionLabel="View sessions"
                    onAction={() => setTab("sessions")}
                    stacked={stacked}
                    trailingChevron
                  />
                </div>
              </section>
            </div>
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
          className="max-w-[460px] rounded-[10px] max-sm:bottom-0 max-sm:left-0 max-sm:top-auto max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none"
        >
          <DialogHeader className="flex-row items-start gap-3 border-b-0 pb-1 sm:pb-1">
            <span
              aria-hidden="true"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] bg-[#FDF3F0] text-[#DE896A]"
            >
              <Lock className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <DialogTitle className="text-[18px] leading-6 text-[#1F2937]">Change password</DialogTitle>
              <DialogDescription className="mt-0">Update your account password securely.</DialogDescription>
            </div>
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
