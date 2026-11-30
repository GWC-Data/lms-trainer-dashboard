"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiClient } from "@/services/api/apiClient";
import { useAppDispatch } from "@/store/hooks";
import { clearSession } from "@/store/slices/authSlice";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { getApiErrorMessage } from "@/features/workspace/errors";

interface DeviceSession {
  id: string;
  deviceId?: string;
  userAgent?: string | null;
  ipAddress?: string | null;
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

/**
 * A readable name for a device, from its user-agent.
 *
 * The list previously printed the first 80 characters of the raw user agent,
 * which is unreadable and tells nobody whether a row is the laptop they left
 * at the office. Browser and platform are what make a row recognisable.
 * Order matters: Edge and Opera both claim to be Chrome, Chrome claims Safari.
 */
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

/**
 * Change password (POST /auth/change-password), signed-in devices
 * (GET /auth/sessions) and sign out everywhere (POST /auth/logout-all).
 */
export default function AccountSecurity() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const mountedRef = useRef(true);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [sessions, setSessions] = useState<DeviceSession[] | null>(null);
  const [limit, setLimit] = useState<DeviceLimit | null>(null);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsError, setSessionsError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const [confirmSignOutAll, setConfirmSignOutAll] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  /**
   * The v1 envelope is `{ success, message, data: { devices, activeDevices,
   * maxDevices, unlimited } }`. This read `res.data.data` as the array itself
   * — the pre-v1 shape — so `Array.isArray` was always false and the panel
   * showed "No active sessions" no matter how many devices were signed in.
   * Both shapes are accepted so neither side of the cutover shows an empty
   * list.
   */
  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    try {
      const res = await apiClient.get<{ data?: SessionsPayload | DeviceSession[] }>(
        "/auth/sessions",
        // Sessions change on other devices, so a cached answer would be
        // quietly wrong; this read always goes to the server.
        { params: { t: Date.now() } },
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
      setSessionsError("");
    } catch (cause) {
      if (mountedRef.current) {
        setSessionsError(getApiErrorMessage(cause, "Unable to load signed-in devices."));
      }
    } finally {
      if (mountedRef.current) {
        setSessionsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const validatePassword = (password: string): string | null => {
    if (password.length < 8) return "Password must be at least 8 characters long.";
    if (!/[A-Z]/.test(password)) return "Password must include at least one uppercase letter.";
    if (!/[a-z]/.test(password)) return "Password must include at least one lowercase letter.";
    if (!/\d/.test(password)) return "Password must include at least one numeric digit.";
    return null;
  };

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (!currentPassword) {
      setMessage({ tone: "error", text: "Enter your current password." });
      return;
    }
    const complexityError = validatePassword(newPassword);
    if (complexityError) {
      setMessage({ tone: "error", text: complexityError });
      return;
    }
    if (newPassword !== confirm) {
      setMessage({ tone: "error", text: "The new passwords do not match." });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const res = await apiClient.post<{ message?: string }>("/auth/change-password", {
        currentPassword,
        newPassword,
      });
      if (!mountedRef.current) return;
      setMessage({ tone: "ok", text: res.data?.message || "Password updated successfully." });
      setCurrentPassword("");
      setNewPassword("");
      setConfirm("");
      void loadSessions();
    } catch (cause) {
      if (mountedRef.current) {
        setMessage({ tone: "error", text: getApiErrorMessage(cause, "Unable to change the password.") });
      }
    } finally {
      if (mountedRef.current) setSaving(false);
    }
  };

  /** "2 devices signed in", or "1 of 1 device in use" when the role is capped. */
  const deviceSummary = (): string => {
    if (sessions === null) return sessionsError ? "Not available." : "Loading devices...";
    const count = limit?.active ?? sessions.length;
    if (!limit || limit.unlimited) {
      return count === 1
        ? "1 device has an active session for this account."
        : `${count} devices have an active session for this account.`;
    }
    return `${count} of ${limit.max} device${limit.max === 1 ? "" : "s"} in use.`;
  };

  const signOutEverywhere = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await apiClient.post("/auth/logout-all");
    } catch (cause) {
      if (mountedRef.current) {
        setSessionsError(getApiErrorMessage(cause, "Unable to sign out of all devices."));
        setSigningOut(false);
        setConfirmSignOutAll(false);
      }
      return;
    }
    setConfirmSignOutAll(false);
    dispatch(clearSession());
    router.replace("/login");
  };

  const inputClass =
    "w-full rounded-xl border border-[#F3E3D9] bg-white px-3.5 py-2.5 text-sm text-[#102747] placeholder:text-[#64748B] outline-none transition-colors focus:border-[#FF6500] focus:ring-[3px] focus:ring-[rgba(255,101,0,0.15)]";

  return (
    <div className="grid grid-cols-1 lg:grid-cols-10 gap-6 items-stretch">
      <Card className="lg:col-span-4 flex flex-col h-full rounded-2xl border-[#F3E3D9] bg-white shadow-[0_4px_16px_rgba(30,41,59,0.07)] hover:shadow-[0_8px_24px_rgba(30,41,59,0.10)] transition-shadow duration-200">
        <CardHeader className="p-6 pb-6 space-y-3 shrink-0">
          <CardTitle className="text-[17px] font-semibold text-[#102747]">Change password</CardTitle>
          <CardDescription className="text-xs text-[#64748B]">
            Use at least 8 characters with an uppercase letter, a lowercase letter and a digit.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-6 pt-0 flex-1 flex flex-col">
          <form onSubmit={changePassword} noValidate className="flex flex-1 flex-col gap-6">
            <div className="flex flex-col gap-5 w-full">
              <div className="flex flex-col gap-2">
                <label htmlFor="current-password" className="text-xs font-semibold text-[#102747]">
                  Current Password
                </label>
                <input id="current-password" type="password" autoComplete="current-password" required placeholder="Current password"
                  className={inputClass} value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)} />
              </div>
              <div className="flex flex-col gap-2">
                <label htmlFor="new-password" className="text-xs font-semibold text-[#102747]">
                  New Password
                </label>
                <input id="new-password" type="password" autoComplete="new-password" required placeholder="New password"
                  className={inputClass} value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)} />
              </div>
              <div className="flex flex-col gap-2">
                <label htmlFor="confirm-password" className="text-xs font-semibold text-[#102747]">
                  Confirm New Password
                </label>
                <input id="confirm-password" type="password" autoComplete="new-password" required placeholder="Confirm new password"
                  className={inputClass} value={confirm}
                  onChange={(e) => setConfirm(e.target.value)} />
              </div>
              {message && (
                <p role={message.tone === "error" ? "alert" : "status"}
                  className={`text-sm ${message.tone === "error" ? "text-red-600" : "text-green-700"}`}>
                  {message.text}
                </p>
              )}
            </div>
            <Button type="submit" disabled={saving} className="h-10 w-fit px-5">
              {saving ? "Saving..." : "Update password"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="lg:col-span-6 rounded-2xl border-[#F3E3D9] bg-white shadow-[0_4px_16px_rgba(30,41,59,0.07)] hover:shadow-[0_8px_24px_rgba(30,41,59,0.10)] transition-shadow duration-200">
        <CardHeader className="p-6 pb-4">
          <CardTitle className="text-[17px] font-semibold text-[#102747]">Signed-in devices</CardTitle>
          <CardDescription className="text-xs text-[#64748B]">{deviceSummary()}</CardDescription>
        </CardHeader>
        <CardContent className="p-6 pt-0 space-y-4">
          {sessionsError && (
            <p role="alert" className="flex items-center gap-2 text-sm text-red-600">
              <span>{sessionsError}</span>
              <button type="button" onClick={() => void loadSessions()} className="text-xs font-semibold underline hover:text-[#FF6500]">Retry</button>
            </p>
          )}
          {sessions === null && !sessionsError && <p className="text-sm text-[#64748B]">Loading devices...</p>}
          {sessions?.length === 0 && <p className="text-sm text-[#64748B]">No active sessions.</p>}

          {sessions && sessions.length > 0 && (
            <div className="max-h-[260px] overflow-y-auto pr-1 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#F3E3D9] hover:[&::-webkit-scrollbar-thumb]:bg-[#FF6500]/60">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-col justify-between rounded-xl border border-[#F3E3D9] bg-white p-3.5 text-sm shadow-[0_2px_8px_rgba(30,41,59,0.04)] transition-colors hover:border-[#FF6500]/50 min-w-0"
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="font-semibold text-[#102747] leading-snug break-words">
                        {describeDevice(s.userAgent)}
                        {s.current && <span className="ml-1.5 text-xs font-semibold text-[#FF6500]">(this device)</span>}
                      </p>
                      <p className="text-xs text-[#64748B] break-words">
                        {s.ipAddress ? `${s.ipAddress} · ` : ""}
                        {s.current
                          ? "In use now"
                          : `Last active ${s.lastActiveAt ? new Date(s.lastActiveAt).toLocaleString() : "unknown"}`}
                      </p>
                      {s.createdAt && (
                        <p className="text-xs text-[#64748B]">
                          Signed in {new Date(s.createdAt).toLocaleString()}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2.5 pt-3 border-t border-[#F3E3D9]/60">
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => setConfirmSignOutAll(true)} disabled={signingOut}
                className="rounded-xl border border-[#F3E3D9] bg-white px-4 py-2 text-xs font-semibold text-[#102747] hover:bg-[#FFF0E6] hover:text-[#FF6500] hover:border-[#FF6500]/40 transition-colors disabled:opacity-60 cursor-pointer">
                {signingOut ? "Signing out..." : "Sign out of all devices"}
              </button>
              <button type="button" onClick={() => void loadSessions()} disabled={sessionsLoading}
                className="text-xs font-semibold text-[#64748B] hover:text-[#FF6500] underline-offset-4 hover:underline disabled:opacity-50 cursor-pointer">
                {sessionsLoading ? "Refreshing..." : "Refresh"}
              </button>
            </div>
            <p className="text-xs text-[#64748B]">
              Every sign-in lasts 12 hours, after which you sign in again with your password.
            </p>
          </div>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmSignOutAll}
        onOpenChange={setConfirmSignOutAll}
        title="Sign out of all devices?"
        description="Sign out of every device, including this one? You will need to sign in again."
        confirmLabel="Sign out all"
        variant="destructive"
        busy={signingOut}
        onConfirm={signOutEverywhere}
      />
    </div>
  );
}
