"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Circle, Eye, EyeOff, LogOut, Monitor, RefreshCw, Smartphone, Tablet } from "lucide-react";
import { apiClient, deduplicatedGet } from "@/services/api/apiClient";
import { useAppDispatch } from "@/store/hooks";
import { clearSession } from "@/store/slices/authSlice";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DialogFooter } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { getApiErrorMessage } from "@/features/workspace/errors";
import { useElementWidth } from "@/hooks/useElementWidth";
import { parseApiError } from "@/lib/apiErrors";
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

/** Backend limit (`Field.password()`): at most 128 characters, so the inputs stop there. */
const PASSWORD_MAX = 128;

interface PasswordRule {
  label: string;
  test: (next: string, current: string) => boolean;
  /** Rules that describe the new password itself drive the 4-segment strength bar. */
  strength: boolean;
}

/**
 * Mirror of what the server enforces on POST /auth/change-password: `Field.password()` (8-128 characters, a lowercase
 * letter, an uppercase letter and a digit) and, in the service, "the new password must be different from the current one".
 */
const PASSWORD_RULES: PasswordRule[] = [
  { label: "At least 8 characters", test: (v) => v.length >= 8, strength: true },
  { label: "One uppercase letter", test: (v) => /[A-Z]/.test(v), strength: true },
  { label: "One lowercase letter", test: (v) => /[a-z]/.test(v), strength: true },
  { label: "One numeric digit", test: (v) => /\d/.test(v), strength: true },
  { label: "Different from current password", test: (v, current) => v.length > 0 && current.length > 0 && v !== current, strength: false },
];

const STRENGTH_COLOURS = ["bg-[#E5E7EB]", "bg-[#EF4444]", "bg-[#F59E0B]", "bg-[#84CC16]", "bg-[#22C55E]"];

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
  autoFocus,
}: {
  id: string;
  value: string;
  onChange: (val: string) => void;
  autoComplete: string;
  placeholder: string;
  invalid?: boolean;
  describedBy?: string;
  autoFocus?: boolean;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative flex items-center">
      <Input
        id={id}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        required
        autoFocus={autoFocus}
        maxLength={PASSWORD_MAX}
        placeholder={placeholder}
        invalid={invalid}
        describedBy={describedBy}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-[42px] rounded-[6px] pr-11 text-[14px] placeholder:text-[#9CA3AF] max-sm:min-h-11 max-sm:text-base"
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[6px] text-[#64748B] transition-[background-color,color,transform] duration-150 hover:bg-[#F1F5F9] hover:text-[#102747] active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] motion-reduce:transition-none max-sm:h-10 max-sm:w-10"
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

/**
 * Change password form (`POST /auth/change-password`), laid out for a dialog: a scrollable body and a footer that stays
 * reachable (also with the on-screen keyboard open). Closing the dialog unmounts it, which clears every sensitive field.
 */
export function ChangePasswordForm({
  onPasswordUpdated,
  onSuccess,
  onCancel,
  onStateChange,
}: {
  onPasswordUpdated?: () => void;
  /** Called with the server message after a successful update (the dialog closes here). */
  onSuccess?: (message: string) => void;
  onCancel?: () => void;
  /** Reports whether the form holds typed values and whether a submission is in flight. */
  onStateChange?: (state: { dirty: boolean; saving: boolean }) => void;
}) {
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

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const dirty = Boolean(currentPassword || newPassword || confirm);
  useEffect(() => {
    onStateChange?.({ dirty, saving });
  }, [dirty, saving, onStateChange]);

  const results = PASSWORD_RULES.map((rule) => rule.test(newPassword, currentPassword));
  const metCount = results.filter(Boolean).length;
  const strengthCount = PASSWORD_RULES.reduce((n, rule, i) => n + (rule.strength && results[i] ? 1 : 0), 0);
  const allMet = metCount === PASSWORD_RULES.length;
  const matches = confirm.length > 0 && confirm === newPassword;
  const canSubmit = Boolean(currentPassword) && allMet && matches;

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;

    const errors: { current?: string; next?: string; confirm?: string } = {};
    if (!currentPassword) errors.current = "Enter your current password.";
    const complexityError = validatePassword(newPassword);
    if (complexityError) errors.next = complexityError;
    else if (newPassword === currentPassword) errors.next = "The new password must be different from the current one.";
    if (newPassword !== confirm) errors.confirm = "Passwords do not match";

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSaving(true);
    try {
      const res = await apiClient.post<{ message?: string }>("/auth/change-password", {
        currentPassword,
        newPassword,
      });
      if (!mountedRef.current) return;
      const message = res.data?.message || "Password updated";
      setCurrentPassword("");
      setNewPassword("");
      setConfirm("");
      setFieldErrors({});
      onPasswordUpdated?.();
      onSuccess?.(message);
    } catch (cause) {
      if (mountedRef.current) {
        // Server field errors go under their field; anything else is a toast.
        const parsed = parseApiError(cause, "Unable to change the password.");
        const message = getApiErrorMessage(cause, "Unable to change the password.");
        if (parsed.fieldErrors.currentPassword) {
          setFieldErrors({ current: parsed.fieldErrors.currentPassword });
        } else if (parsed.fieldErrors.newPassword) {
          setFieldErrors({ next: parsed.fieldErrors.newPassword });
        } else if (/different from the current/i.test(message)) {
          setFieldErrors({ next: message });
        } else {
          toast.error(message);
        }
      }
    } finally {
      if (mountedRef.current) setSaving(false);
    }
  };

  const labelCls = "block text-[13px] font-semibold leading-4 text-[#142B49]";
  const errCls = "form-reveal text-[12px] font-medium leading-4 text-destructive";

  return (
    <form onSubmit={changePassword} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4 pt-2">
        <div className="space-y-1.5">
          <label htmlFor="current-password" className={labelCls}>
            Current password
          </label>
          <PasswordInput
            id="current-password"
            autoFocus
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

        <div className="my-4 border-t border-[#E5E7EB]" />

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

        {/* Live requirements, mirrored from the server rules */}
        <div className="mt-4">
          <div className="flex items-baseline justify-between gap-2">
            <p id="new-password-rules-title" className="text-[13px] font-semibold leading-4 text-[#475569]">
              Password requirements
            </p>
            <p className="text-[12px] tabular-nums text-[#64748B]" aria-live="polite">
              {metCount} of {PASSWORD_RULES.length} met
            </p>
          </div>
          <div className="mt-2 grid grid-cols-4 gap-1" aria-hidden="true">
            {[1, 2, 3, 4].map((segment) => (
              <span
                key={segment}
                className={cn(
                  "h-1 rounded-full transition-colors duration-150 motion-reduce:transition-none",
                  segment <= strengthCount ? STRENGTH_COLOURS[strengthCount] : STRENGTH_COLOURS[0]
                )}
              />
            ))}
          </div>
          <ul
            id="new-password-rules"
            aria-labelledby="new-password-rules-title"
            className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2.5 min-[380px]:grid-cols-2"
          >
            {PASSWORD_RULES.map((rule, i) => {
              const met = results[i];
              return (
                <li
                  key={rule.label}
                  className={cn(
                    "flex items-center gap-2 text-[12px] leading-4 transition-colors duration-150 motion-reduce:transition-none",
                    met ? "text-[#15803D]" : "text-[#64748B]"
                  )}
                >
                  {met ? (
                    <Check className="form-pop h-3 w-3 shrink-0 stroke-[3] text-[#22C55E]" aria-hidden="true" />
                  ) : (
                    <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-[#94A3B8]" />
                  )}
                  <span className="min-w-0">{rule.label}</span>
                  <span className="sr-only">{met ? "(met)" : "(not met)"}</span>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="mt-4 space-y-1.5">
          <label htmlFor="confirm-password" className={labelCls}>
            Confirm new password
          </label>
          <PasswordInput
            id="confirm-password"
            autoComplete="new-password"
            placeholder="Re-enter new password"
            invalid={Boolean(fieldErrors.confirm) || (confirm.length > 0 && !matches)}
            describedBy="confirm-password-status"
            value={confirm}
            onChange={(val) => {
              setConfirm(val);
              if (fieldErrors.confirm) setFieldErrors((p) => ({ ...p, confirm: undefined }));
            }}
          />
          <p
            id="confirm-password-status"
            role={confirm.length > 0 && !matches ? "alert" : "status"}
            className={cn("text-[12px] font-medium leading-4", matches ? "text-[#15803D]" : "text-destructive", confirm.length === 0 && "hidden")}
          >
            {confirm.length === 0 ? "" : matches ? "Passwords match" : "Passwords do not match"}
          </p>
        </div>
      </div>

      <DialogFooter className="gap-2.5 px-5 py-4 sm:justify-end sm:px-5 sm:py-4">
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={saving}
            className="h-10 rounded-[6px] px-4 text-[14px] font-semibold max-sm:min-h-11"
          >
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          isLoading={saving}
          disabled={saving || !canSubmit}
          className={cn(
            "h-10 rounded-[6px] px-5 text-[14px] font-semibold transition-[background-color,transform] duration-150 active:translate-y-px motion-reduce:active:translate-y-0 max-sm:min-h-11",
            !saving && !canSubmit && "disabled:border-transparent disabled:bg-[#FBD5C5] disabled:text-white/90 disabled:opacity-100",
            saving && "disabled:opacity-100"
          )}
        >
          {saving ? "Updating…" : "Update password"}
        </Button>
      </DialogFooter>
    </form>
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
  const [panelRef, panelWidth] = useElementWidth<HTMLDivElement>();
  const wide = panelWidth >= 640;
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

  /** `limit.active` is the backend's count of distinct signed-in devices; a device can hold several session rows. */
  const summaryParts = (): string[] => {
    if (sessions === null) return [error ? "Unable to load sessions." : "Loading active sessions…"];
    const devices = limit?.active ?? new Set(sessions.map((row) => row.deviceId ?? row.id)).size;
    const rows = sessions.length;
    const deviceText =
      !limit || limit.unlimited
        ? `${devices} signed-in ${devices === 1 ? "device" : "devices"}`
        : `${devices} of ${limit.max} allowed ${limit.max === 1 ? "device" : "devices"} in use`;
    return [deviceText, `${rows} ${rows === 1 ? "session" : "sessions"}`];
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
  const currentRows = (sessions ?? []).filter((row) => row.current);
  const otherRows = (sessions ?? []).filter((row) => !row.current);
  const ROW_COLS = "[grid-template-columns:minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_auto]";

  const renderRow = (s: DeviceSession, index: number) => {
    const deviceCategory = getDeviceCategory(s.userAgent);
    const deviceName = describeDevice(s.userAgent);
    const lastActive = s.current ? "In use now" : formatSessionTime(s.lastActiveAt);
    const signedIn = formatSessionTime(s.createdAt);

    const meta = (label: string, value: string, strong?: boolean) => (
      <div className="min-w-0">
        {!wide && <p className="text-[12px] leading-4 text-[#64748B]">{label}</p>}
        <p
          className={cn(
            "text-[13px] leading-5 tabular-nums",
            strong ? "font-medium text-emerald-700" : "text-[#334155]",
            !wide && "mt-0.5"
          )}
        >
          {value}
        </p>
      </div>
    );

    return (
      <li
        key={`${s.id}-${refreshCycle}`}
        style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
        className="session-card-enter"
      >
        <div
          className={cn(
            "group grid gap-x-4 gap-y-3 px-4 py-3 transition-colors duration-150 motion-reduce:transition-none sm:px-5",
            wide ? cn("items-center", ROW_COLS) : "grid-cols-1",
            s.current ? "bg-emerald-50/60 hover:bg-emerald-50" : "hover:bg-[#F8FAFC]"
          )}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border transition-colors duration-150 motion-reduce:transition-none",
                s.current ? "border-emerald-200 bg-white" : "border-[#E5E7EB] bg-[#F8FAFC]"
              )}
            >
              <DeviceIcon userAgent={s.userAgent} current={s.current} />
            </div>
            <div className="min-w-0">
              <p className="break-words text-[14px] font-medium leading-5 text-[#142B49]">{deviceName}</p>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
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
            </div>
          </div>

          {wide ? (
            <>
              {meta("Last active", lastActive, s.current)}
              {meta("Signed in", signedIn)}
            </>
          ) : (
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 min-[420px]:grid-cols-[repeat(2,minmax(0,1fr))]">
              {meta("Last active", lastActive, s.current)}
              {meta("Signed in", signedIn)}
            </div>
          )}

          <Button
            type="button"
            variant="outline"
            onClick={() => void revokeOne(s)}
            disabled={revokingId !== null || signingOut}
            aria-label={"Sign out " + deviceName + (s.current ? " (this device)" : "")}
            className={cn(
              "shrink-0 gap-1.5 rounded-[6px] bg-white px-3 text-[13px] font-medium text-[#475569] transition-colors duration-150 hover:border-red-200 hover:bg-red-50 hover:text-red-700",
              wide ? "h-8 w-[108px] justify-self-end" : "h-11 w-full"
            )}
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            {revokingId === s.id ? "Signing out..." : "Sign out"}
          </Button>
        </div>
      </li>
    );
  };

  return (
    <div ref={panelRef} className="flex min-w-0 flex-col">
      {/* Header: title, authoritative counts, refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[16px] font-semibold leading-6 text-[#142B49]">Devices &amp; sessions</h2>
            {isRefreshing && (
              <span role="status" className="loader-fade-in text-[12px] font-medium text-[#8C4438]">
                Refreshing…
              </span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {summaryParts().map((part) => (
              <span
                key={part}
                className="inline-flex h-5 items-center rounded-[6px] bg-[#F1F5F9] px-2 text-[12px] font-medium tabular-nums text-[#475569]"
              >
                {part}
              </span>
            ))}
          </div>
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
          <div
            className={cn(
              "transition-opacity duration-150 motion-reduce:transition-none",
              isRefreshing && "pointer-events-none opacity-60"
            )}
          >
            {wide && (
              <div
                aria-hidden="true"
                className={cn(
                  "grid gap-x-4 border-b border-[#F1F5F9] bg-[#F8FAFC] px-4 py-2 text-[12px] font-medium text-[#64748B] sm:px-5",
                  ROW_COLS
                )}
              >
                <span>Device</span>
                <span>Last active</span>
                <span>Signed in</span>
                <span className="w-[108px]" />
              </div>
            )}

            {currentRows.length > 0 && (
              <ul aria-label="Current session" className="divide-y divide-emerald-100">
                {currentRows.map(renderRow)}
              </ul>
            )}

            {currentRows.length > 0 && (
              <p className="border-y border-[#F1F5F9] bg-[#F8FAFC] px-4 py-2 text-[12px] font-medium text-[#64748B] sm:px-5">
                Other sessions{otherRows.length > 0 ? ` · ${otherRows.length}` : ""}
              </p>
            )}

            {otherRows.length > 0 ? (
              <ul aria-label="Other sessions" className="divide-y divide-[#F1F5F9]">
                {otherRows.map((row, index) => renderRow(row, index + currentRows.length))}
              </ul>
            ) : (
              currentRows.length > 0 && (
                <p className="px-4 py-3 text-[13px] text-[#64748B] sm:px-5">No other active sessions.</p>
              )
            )}
          </div>
        ) : null}
      </div>

      {/* Security footer */}
      <div className="flex flex-col gap-3 border-t border-[#E5E7EB] bg-[#F8FAFC] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5">
        <p className="min-w-0 text-[13px] leading-5 text-[#64748B]">
          Every sign-in lasts 12 hours, after which you sign in again with your password.
        </p>
        <Button
          type="button"
          variant="outline"
          onClick={() => void signOutEverywhere()}
          disabled={signingOut}
          className="h-9 w-full shrink-0 rounded-[6px] border-red-200 bg-white text-[13px] text-red-700 transition-colors duration-150 hover:border-red-300 hover:bg-red-50 hover:text-red-800 max-sm:min-h-11 sm:w-fit"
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
      const body = await deduplicatedGet<
        { data?: SessionsPayload | DeviceSession[] } | SessionsPayload | DeviceSession[]
      >("/auth/sessions");
      if (!mountedRef.current) return;
      const payload = (
        body && !Array.isArray(body) && "data" in body ? body.data ?? body : body
      ) as SessionsPayload | DeviceSession[] | undefined;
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
