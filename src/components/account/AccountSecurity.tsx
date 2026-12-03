"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Circle, Clock, Eye, EyeOff, LogIn, LogOut, Monitor, RefreshCw, Smartphone, Tablet } from "lucide-react";
import { apiClient } from "@/services/api/apiClient";
import { useAppDispatch } from "@/store/hooks";
import { clearSession } from "@/store/slices/authSlice";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { getApiErrorMessage } from "@/features/workspace/errors";
import { confirmDestructiveAction } from "@/lib/confirmDiscard";
import { cn } from "@/lib/utils";

export interface DeviceSession {
  id: string;
  deviceId?: string;
  userAgent?: string | null;
  lastActiveAt?: string | null;
  createdAt?: string | null;
  current?: boolean;
}

/** The `GET /auth/sessions` payload: the rows plus the account's device limit. */
interface SessionsPayload {
  devices?: DeviceSession[];
  activeDevices?: number;
  maxDevices?: number;
  unlimited?: boolean;
}

interface DeviceLimit {
  active: number;
  max: number;
  unlimited: boolean;
}

const BROWSERS: [RegExp, string][] = [
  [/\bEdg(?:e|A|iOS)?\//i, "Edge"],
  [/\bOPR\/|\bOpera\//i, "Opera"],
  [/\bSamsungBrowser\//i, "Samsung Internet"],
  [/\bFirefox\/|\bFxiOS\//i, "Firefox"],
  [/\bChrome\/|\bCriOS\//i, "Chrome"],
  [/\bSafari\//i, "Safari"],
];

const PLATFORMS: [RegExp, string][] = [
  [/\bWindows NT\b/i, "Windows"],
  [/\b(iPhone|iPod)\b/i, "iPhone"],
  [/\biPad\b/i, "iPad"],
  [/\bAndroid\b/i, "Android"],
  [/\bMac OS X\b|\bMacintosh\b/i, "macOS"],
  [/\bCrOS\b/i, "ChromeOS"],
  [/\bLinux\b/i, "Linux"],
];

const describeDevice = (userAgent: string | null | undefined): string => {
  if (!userAgent) return "Unknown device";
  const browser = BROWSERS.find(([pattern]) => pattern.test(userAgent))?.[1] ?? null;
  const platform = PLATFORMS.find(([pattern]) => pattern.test(userAgent))?.[1] ?? null;
  if (browser && platform) return `${browser} on ${platform}`;
  return browser ?? platform ?? "Unknown device";
};

const getDeviceCategory = (userAgent: string | null | undefined): "Tablet" | "Mobile" | "Desktop" => {
  if (userAgent && /\biPad\b|\bTablet\b/i.test(userAgent)) return "Tablet";
  if (userAgent && /\b(iPhone|iPod|Android)\b/i.test(userAgent)) return "Mobile";
  return "Desktop";
};

const DeviceIcon = ({
  userAgent,
  current,
}: {
  userAgent: string | null | undefined;
  current?: boolean;
}) => {
  const iconClass = cn(
    "h-[18px] w-[18px] shrink-0 stroke-[1.75] transition-colors duration-200 motion-reduce:transition-none",
    current ? "text-emerald-700" : "text-[#64748B] group-hover:text-[#142B49]"
  );
  const category = getDeviceCategory(userAgent);
  if (category === "Tablet") {
    return <Tablet className={iconClass} aria-hidden="true" />;
  }
  if (category === "Mobile") {
    return <Smartphone className={iconClass} aria-hidden="true" />;
  }
  return <Monitor className={iconClass} aria-hidden="true" />;
};

const tsFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const formatSessionTime = (iso: string | null | undefined): string => {
  if (!iso) return "unknown";
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? "unknown" : tsFormat.format(ms);
};

/** Display-only mirror of the rules enforced in `validatePassword` below. */
const PASSWORD_RULES: { label: string; test: (value: string) => boolean }[] = [
  { label: "At least 8 characters", test: (v) => v.length >= 8 },
  { label: "One uppercase letter", test: (v) => /[A-Z]/.test(v) },
  { label: "One lowercase letter", test: (v) => /[a-z]/.test(v) },
  { label: "One numeric digit", test: (v) => /\d/.test(v) },
];

const validatePassword = (password: string): string | null => {
  if (password.length < 8) return "Password must be at least 8 characters long.";
  if (!/[A-Z]/.test(password)) return "Password must include at least one uppercase letter.";
  if (!/[a-z]/.test(password)) return "Password must include at least one lowercase letter.";
  if (!/\d/.test(password)) return "Password must include at least one numeric digit.";
  return null;
};

function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  placeholder,
  invalid,
  describedBy,
}: {
  id: string;
  value: string;
  onChange: (val: string) => void;
  autoComplete: string;
  placeholder: string;
  invalid?: boolean;
  describedBy?: string;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative flex items-center">
      <Input
        id={id}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        required
        placeholder={placeholder}
        invalid={invalid}
        describedBy={describedBy}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 rounded-[6px] pr-11 text-[14px] max-sm:min-h-11 max-sm:text-base"
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[6px] text-[#64748B] transition-colors duration-150 hover:bg-[#F1F5F9] hover:text-[#102747] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none max-sm:h-10 max-sm:w-10"
      >
        {visible ? (
          <EyeOff className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Eye className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

/** Change password form (`POST /auth/change-password`). Unmounting resets sensitive fields cleanly. */
export function ChangePasswordForm({ onPasswordUpdated }: { onPasswordUpdated?: () => void }) {
  const mountedRef = useRef(true);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    current?: string;
    next?: string;
    confirm?: string;
  }>({});
  const [statusMessage, setStatusMessage] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;

    const errors: { current?: string; next?: string; confirm?: string } = {};
    if (!currentPassword) errors.current = "Enter your current password.";
    const complexityError = validatePassword(newPassword);
    if (complexityError) errors.next = complexityError;
    if (newPassword !== confirm) errors.confirm = "The new passwords do not match.";

    setFieldErrors(errors);
    setStatusMessage(null);
    if (Object.keys(errors).length > 0) return;

    setSaving(true);
    try {
      const res = await apiClient.post<{ message?: string }>("/auth/change-password", {
        currentPassword,
        newPassword,
      });
      if (!mountedRef.current) return;
      setStatusMessage({
        tone: "ok",
        text: res.data?.message || "Password updated successfully.",
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirm("");
      setFieldErrors({});
      onPasswordUpdated?.();
    } catch (cause) {
      if (mountedRef.current) {
        setStatusMessage({
          tone: "error",
          text: getApiErrorMessage(cause, "Unable to change the password."),
        });
      }
    } finally {
      if (mountedRef.current) setSaving(false);
    }
  };

  const labelCls = "block text-[13px] font-medium leading-4 text-[#142B49]";
  const errCls = "form-reveal text-[12px] font-medium leading-4 text-destructive";

  return (
    <div>
      <h2 className="text-[16px] font-semibold leading-6 text-[#142B49]">Change password</h2>
      <p className="mt-0.5 text-[13px] leading-5 text-[#64748B]">
        Choose a strong password that you do not use anywhere else.
      </p>

      <form onSubmit={changePassword} noValidate className="mt-4 max-w-[480px] space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="current-password" className={labelCls}>
            Current password
          </label>
          <PasswordInput
            id="current-password"
            autoComplete="current-password"
            placeholder="Enter current password"
            invalid={Boolean(fieldErrors.current)}
            describedBy={fieldErrors.current ? "current-password-error" : undefined}
            value={currentPassword}
            onChange={(val) => {
              setCurrentPassword(val);
              if (fieldErrors.current) setFieldErrors((p) => ({ ...p, current: undefined }));
            }}
          />
          {fieldErrors.current && (
            <p id="current-password-error" role="alert" className={errCls}>
              {fieldErrors.current}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <div className="space-y-1.5">
            <label htmlFor="new-password" className={labelCls}>
              New password
            </label>
            <PasswordInput
              id="new-password"
              autoComplete="new-password"
              placeholder="Enter new password"
              invalid={Boolean(fieldErrors.next)}
              describedBy={fieldErrors.next ? "new-password-error new-password-rules" : "new-password-rules"}
              value={newPassword}
              onChange={(val) => {
                setNewPassword(val);
                if (fieldErrors.next) setFieldErrors((p) => ({ ...p, next: undefined }));
              }}
            />
            {fieldErrors.next && (
              <p id="new-password-error" role="alert" className={errCls}>
                {fieldErrors.next}
              </p>
            )}
          </div>

          {/* Live requirements checklist, directly beneath the field */}
          <ul id="new-password-rules" aria-label="Password requirements" className="grid grid-cols-1 gap-x-4 gap-y-1.5 min-[420px]:grid-cols-2">
            {PASSWORD_RULES.map((rule) => {
              const met = rule.test(newPassword);
              return (
                <li
                  key={rule.label}
                  className={cn(
                    "flex items-center gap-2 text-[13px] leading-5 transition-colors duration-150 motion-reduce:transition-none",
                    met ? "text-emerald-700" : "text-[#64748B]"
                  )}
                >
                  <span
                    key={met ? "met" : "unmet"}
                    aria-hidden="true"
                    className={cn(
                      "flex h-4 w-4 shrink-0 items-center justify-center rounded-full transition-colors duration-150 motion-reduce:transition-none",
                      met ? "form-pop bg-emerald-600 text-white" : "border border-[#CBD5E1] text-transparent"
                    )}
                  >
                    {met ? <Check className="h-3 w-3 stroke-[3]" /> : <Circle className="h-0 w-0" />}
                  </span>
                  <span>{rule.label}</span>
                  <span className="sr-only">{met ? "(met)" : "(not met)"}</span>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="confirm-password" className={labelCls}>
            Confirm new password
          </label>
          <PasswordInput
            id="confirm-password"
            autoComplete="new-password"
            placeholder="Re-enter new password"
            invalid={Boolean(fieldErrors.confirm)}
            describedBy={fieldErrors.confirm ? "confirm-password-error" : undefined}
            value={confirm}
            onChange={(val) => {
              setConfirm(val);
              if (fieldErrors.confirm) setFieldErrors((p) => ({ ...p, confirm: undefined }));
            }}
          />
          {fieldErrors.confirm && (
            <p id="confirm-password-error" role="alert" className={errCls}>
              {fieldErrors.confirm}
            </p>
          )}
        </div>

        {statusMessage && (
          <p
            role={statusMessage.tone === "error" ? "alert" : "status"}
            className={`form-reveal rounded-[6px] border px-3 py-2 text-[13px] font-medium ${
              statusMessage.tone === "error"
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-emerald-200 bg-emerald-50 text-emerald-700"
            }`}
          >
            {statusMessage.text}
          </p>
        )}

        <div className="pt-1">
          <Button
            type="submit"
            isLoading={saving}
            disabled={saving}
            className="h-9 rounded-[6px] px-4 text-[14px] font-medium active:translate-y-px motion-reduce:active:translate-y-0 max-sm:min-h-11 max-sm:w-full"
          >
            {saving ? "Updating..." : "Update password"}
          </Button>
        </div>
      </form>
    </div>
  );
}

/** Active sessions panel (`GET /auth/sessions` and `POST /auth/logout-all`). */
export function ActiveSessionsPanel({
  sessions,
  limit,
  loading,
  error,
  onRefresh,
}: {
  sessions: DeviceSession[] | null;
  limit: DeviceLimit | null;
  loading: boolean;
  error: string;
  onRefresh: () => void;
}) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const mountedRef = useRef(true);
  const wasLoadingRef = useRef(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [refreshCycle, setRefreshCycle] = useState(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (wasLoadingRef.current && !loading) {
      setRefreshCycle((cycle) => cycle + 1);
    }
    wasLoadingRef.current = loading;
  }, [loading]);

  const sessionSummary = (): string => {
    if (sessions === null) return error ? "Unable to load sessions." : "Loading active sessions…";
    const count = limit?.active ?? sessions.length;
    if (!limit || limit.unlimited) {
      return `${count} active ${count === 1 ? "session" : "sessions"}`;
    }
    return `${count} of ${limit.max} active ${limit.max === 1 ? "session" : "sessions"}`;
  };

  const signOutEverywhere = async () => {
    if (signingOut) return;
    const confirmed = await confirmDestructiveAction({
      title: "Sign out of all devices?",
      text: "This will end every active session for your account, including this one. You will need to sign in again.",
      confirmLabel: "Sign out all",
    });
    if (!confirmed) return;
    setSigningOut(true);
    setSignOutError("");
    try {
      await apiClient.post("/auth/logout-all");
    } catch (cause) {
      if (mountedRef.current) {
        setSignOutError(getApiErrorMessage(cause, "Unable to sign out of all devices."));
        setSigningOut(false);
      }
      return;
    }
    dispatch(clearSession());
    router.replace("/login");
  };

  /** Signs out one session via DELETE /auth/sessions/:id (the server only revokes sessions of the caller's own account). */
  const revokeOne = async (target: DeviceSession) => {
    if (revokingId) return;
    const confirmed = await confirmDestructiveAction({
      title: target.current ? "Sign out this device?" : "Sign out this session?",
      text: target.current
        ? "This is your current session. You will be signed out of this device immediately and taken to the login page."
        : "Are you sure you want to sign out this session? That device will need to sign in again.",
      confirmLabel: "Sign out",
    });
    if (!confirmed) return;
    setRevokingId(target.id);
    try {
      await apiClient.delete(`/auth/sessions/${encodeURIComponent(target.id)}`);
    } catch (cause) {
      toast.error("Unable to sign out session", {
        description: getApiErrorMessage(cause, "Please try again."),
      });
      if (mountedRef.current) setRevokingId(null);
      return;
    }
    if (target.current) {
      // Our own session is gone: clear local auth state and leave immediately.
      toast.success("Current session signed out");
      dispatch(clearSession());
      router.replace("/login");
      return;
    }
    toast.success("Session signed out successfully");
    if (mountedRef.current) {
      setRevokingId(null);
      onRefresh();
    }
  };

  const displayError = signOutError || error;
  const isRefreshing = loading && sessions !== null;

  return (
    <div className="flex min-w-0 flex-col">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[16px] font-semibold leading-6 text-[#142B49]">Active sessions</h2>
            {isRefreshing && (
              <span role="status" className="loader-fade-in text-[12px] font-medium text-[#8C4438]">
                Refreshing…
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[13px] leading-5 tabular-nums text-[#64748B]">{sessionSummary()}</p>
        </div>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={onRefresh}
              disabled={loading}
              aria-label="Refresh active sessions"
              className="h-9 w-9 shrink-0 rounded-[6px] max-sm:h-11 max-sm:w-11"
            >
              <RefreshCw
                className={cn("h-4 w-4", loading && "animate-spin text-[#DE896A] motion-reduce:animate-none")}
                aria-hidden="true"
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Refresh sessions</TooltipContent>
        </Tooltip>
      </div>

      <div className="relative">
        {isRefreshing && (
          <div aria-hidden="true" className="absolute inset-x-0 top-0 z-10 h-[2px] overflow-hidden bg-[#FDF3F0]">
            <div className="session-refresh-bar h-full w-1/3 rounded-full bg-[#DE896A]" />
          </div>
        )}

        {displayError && (
          <p
            role="alert"
            className="flex flex-wrap items-center gap-2 border-b border-[#E5E7EB] bg-red-50 px-4 py-2.5 text-[13px] text-red-700 sm:px-5"
          >
            <span>{displayError}</span>
            <button type="button" onClick={onRefresh} className="min-h-8 font-medium underline hover:text-[#8C4438] max-sm:min-h-11">
              Retry
            </button>
          </p>
        )}

        {sessions === null && !error ? (
          <div className="divide-y divide-[#F1F5F9]" role="status" aria-label="Loading sessions">
            {[0, 1].map((idx) => (
              <div key={idx} className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
                <Skeleton className="h-9 w-9 shrink-0 rounded-[6px]" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3.5 w-56 max-w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : sessions && sessions.length === 0 ? (
          <div className="flex items-center gap-3 px-4 py-5 sm:px-5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-[#F1F5F9] text-[#64748B]">
              <Monitor className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[14px] font-semibold text-[#142B49]">No active sessions</p>
              <p className="text-[13px] text-[#64748B]">Signed-in devices will appear here.</p>
            </div>
          </div>
        ) : sessions && sessions.length > 0 ? (
          <ul
            aria-label="Active sessions list"
            className={cn(
              "divide-y divide-[#F1F5F9] transition-opacity duration-150 motion-reduce:transition-none",
              isRefreshing && "pointer-events-none opacity-60"
            )}
          >
            {sessions.map((s, index) => {
              const deviceCategory = getDeviceCategory(s.userAgent);
              const lastActiveLabel = s.current ? "In use now" : formatSessionTime(s.lastActiveAt);
              const signedInLabel = formatSessionTime(s.createdAt);
              const deviceName = describeDevice(s.userAgent);

              return (
                <li
                  key={`${s.id}-${refreshCycle}`}
                  style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
                  className="session-card-enter"
                >
                  <div
                    className={cn(
                      "group flex flex-col gap-3 px-4 py-3.5 transition-colors duration-150 motion-reduce:transition-none sm:flex-row sm:items-start sm:px-5",
                      s.current ? "bg-emerald-50/40 hover:bg-emerald-50/70" : "hover:bg-[#F8FAFC]"
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <div
                        className={cn(
                          "flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] ring-1 transition-colors duration-150 motion-reduce:transition-none",
                          s.current ? "bg-emerald-100/80 ring-emerald-200/80" : "bg-[#F1F5F9] ring-[#E5E7EB]"
                        )}
                      >
                        <DeviceIcon userAgent={s.userAgent} current={s.current} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <p className="min-w-0 break-words text-[14px] font-semibold leading-5 text-[#142B49]">{deviceName}</p>
                          <Badge tone="neutral" className="h-5 rounded-[6px] bg-[#F1F5F9] px-2 text-[11.5px] font-medium text-[#475569]">
                            {deviceCategory}
                          </Badge>
                          {s.current && (
                            <Badge tone="green" className="h-5 gap-1.5 rounded-[6px] px-2 text-[11.5px] font-medium">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
                              Current session
                            </Badge>
                          )}
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] leading-5">
                          <span className="inline-flex min-w-0 items-center gap-1.5">
                            <Clock className={cn("h-3.5 w-3.5 shrink-0", s.current ? "text-emerald-600" : "text-[#94A3B8]")} aria-hidden="true" />
                            <span className="text-[#64748B]">Last active</span>
                            <span
                              className={cn("font-medium tabular-nums", s.current ? "text-emerald-700" : "text-[#334155]")}
                              title={s.current && s.lastActiveAt ? "Updated " + formatSessionTime(s.lastActiveAt) : undefined}
                            >
                              {lastActiveLabel}
                            </span>
                          </span>
                          <span className="inline-flex min-w-0 items-center gap-1.5">
                            <LogIn className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" aria-hidden="true" />
                            <span className="text-[#64748B]">Signed in</span>
                            <span className="font-medium tabular-nums text-[#334155]">{signedInLabel}</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void revokeOne(s)}
                      disabled={revokingId !== null || signingOut}
                      aria-label={"Sign out " + deviceName + (s.current ? " (this device)" : "")}
                      className="h-9 w-full shrink-0 gap-1.5 rounded-[6px] px-3 text-[13px] font-medium text-[#475569] hover:border-red-200 hover:bg-red-50 hover:text-red-700 max-sm:min-h-11 sm:w-auto"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      {revokingId === s.id ? "Signing out..." : "Sign out"}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>

      {/* Security footer */}
      <div className="flex flex-col gap-2.5 border-t border-[#E5E7EB] bg-[#F8FAFC] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <p className="text-[13px] leading-5 text-[#64748B]">
          Every sign-in lasts 12 hours, after which you sign in again with your password.
        </p>
        <Button
          type="button"
          variant="outline"
          onClick={() => void signOutEverywhere()}
          disabled={signingOut}
          className="h-9 w-full shrink-0 rounded-[6px] border-red-200 bg-white text-[13px] text-red-700 hover:border-red-300 hover:bg-red-50 hover:text-red-800 max-sm:min-h-11 sm:w-fit"
        >
          <LogOut className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          {signingOut ? "Signing out..." : "Sign out of all devices"}
        </Button>
      </div>
    </div>
  );
}

/** Shared hook for loading `/auth/sessions` once across tab switches. */
export function useAccountSessions() {
  const mountedRef = useRef(true);
  const [sessions, setSessions] = useState<DeviceSession[] | null>(null);
  const [limit, setLimit] = useState<DeviceLimit | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get<{ data?: SessionsPayload | DeviceSession[] }>(
        "/auth/sessions",
        { params: { t: Date.now() } }
      );
      if (!mountedRef.current) return;
      const payload = (res.data?.data ?? res.data) as SessionsPayload | DeviceSession[] | undefined;
      const rows = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.devices)
        ? payload.devices
        : [];
      const totals = Array.isArray(payload) ? undefined : payload;
      const max = Number(totals?.maxDevices);

      setSessions(rows);
      setLimit({
        active: Number.isFinite(Number(totals?.activeDevices))
          ? Number(totals?.activeDevices)
          : new Set(rows.map((row) => row.deviceId ?? row.id)).size,
        max: Number.isFinite(max) ? max : 0,
        unlimited: totals?.unlimited === true || max === 0,
      });
      setError("");
    } catch (cause) {
      if (mountedRef.current) {
        setError(getApiErrorMessage(cause, "Unable to load active sessions."));
      }
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  return { sessions, limit, loading, error, reload: loadSessions };
}

export default function AccountSecurity() {
  const { sessions, limit, loading, error, reload } = useAccountSessions();
  return (
    <div className="space-y-4">
      <div className="rounded-[8px] border border-[#E5E7EB] bg-white p-5 sm:p-6">
        <ChangePasswordForm onPasswordUpdated={() => void reload()} />
      </div>
      <div className="overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white">
        <ActiveSessionsPanel
          sessions={sessions}
          limit={limit}
          loading={loading}
          error={error}
          onRefresh={() => void reload()}
        />
      </div>
    </div>
  );
}
