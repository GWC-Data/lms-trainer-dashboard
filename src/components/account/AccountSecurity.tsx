"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiClient } from "@/services/api/apiClient";
import { useAppDispatch } from "@/store/hooks";
import { clearSession } from "@/store/slices/authSlice";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/Card";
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

const field =
  "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/30";

/**
 * Change password (POST /auth/change-password), signed-in devices
 * (GET /auth/sessions) and sign out everywhere (POST /auth/logout-all).
 */
export default function AccountSecurity() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [sessions, setSessions] = useState<DeviceSession[] | null>(null);
  const [limit, setLimit] = useState<DeviceLimit | null>(null);
  const [sessionsError, setSessionsError] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  /**
   * The v1 envelope is `{ success, message, data: { devices, activeDevices,
   * maxDevices, unlimited } }`. This read `res.data.data` as the array itself
   * — the pre-v1 shape — so `Array.isArray` was always false and the panel
   * showed "No active sessions" no matter how many devices were signed in.
   * Both shapes are accepted so neither side of the cutover shows an empty
   * list.
   */
  const loadSessions = useCallback(async () => {
    try {
      const res = await apiClient.get<{ data?: SessionsPayload | DeviceSession[] }>(
        "/auth/sessions",
        // Sessions change on other devices, so a cached answer would be
        // quietly wrong; this read always goes to the server.
        { params: { t: Date.now() } },
      );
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
      setSessionsError(getApiErrorMessage(cause, "Unable to load signed-in devices."));
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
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
      setMessage({ tone: "ok", text: res.data?.message || "Password updated successfully." });
      setCurrentPassword("");
      setNewPassword("");
      setConfirm("");
      void loadSessions();
    } catch (cause) {
      setMessage({ tone: "error", text: getApiErrorMessage(cause, "Unable to change the password.") });
    } finally {
      setSaving(false);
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
    if (signingOut || !window.confirm("Sign out of every device, including this one?")) return;
    setSigningOut(true);
    try {
      await apiClient.post("/auth/logout-all");
    } catch (cause) {
      setSessionsError(getApiErrorMessage(cause, "Unable to sign out of all devices."));
      setSigningOut(false);
      return;
    }
    dispatch(clearSession());
    router.replace("/login");
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Change password</CardTitle>
          <CardDescription>
            Use at least 8 characters with an uppercase letter, a lowercase letter and a digit.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={changePassword} className="grid max-w-md gap-3">
            <input type="password" autoComplete="current-password" required placeholder="Current password"
              aria-label="Current password" className={field} value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)} />
            <input type="password" autoComplete="new-password" required placeholder="New password"
              aria-label="New password" className={field} value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)} />
            <input type="password" autoComplete="new-password" required placeholder="Confirm new password"
              aria-label="Confirm new password" className={field} value={confirm}
              onChange={(e) => setConfirm(e.target.value)} />
            {message && (
              <p role={message.tone === "error" ? "alert" : "status"}
                className={`text-sm ${message.tone === "error" ? "text-red-600" : "text-green-700"}`}>
                {message.text}
              </p>
            )}
            <button type="submit" disabled={saving}
              className="w-fit rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60">
              {saving ? "Saving..." : "Update password"}
            </button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Signed-in devices</CardTitle>
          <CardDescription>{deviceSummary()}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {sessionsError && <p role="alert" className="text-sm text-red-600">{sessionsError}</p>}
          {sessions === null && !sessionsError && <p className="text-sm text-muted-foreground">Loading devices...</p>}
          {sessions?.length === 0 && <p className="text-sm text-muted-foreground">No active sessions.</p>}
          {sessions?.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm">
              <div>
                <p className="font-medium text-foreground">
                  {describeDevice(s.userAgent)}
                  {s.current ? " (this device)" : ""}
                </p>
                <p className="text-xs text-muted-foreground">
                  {s.ipAddress ? `${s.ipAddress} · ` : ""}
                  {s.current
                    ? "In use now"
                    : `Last active ${s.lastActiveAt ? new Date(s.lastActiveAt).toLocaleString() : "unknown"}`}
                </p>
                {s.createdAt && (
                  <p className="text-xs text-muted-foreground">
                    Signed in {new Date(s.createdAt).toLocaleString()}
                  </p>
                )}
              </div>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button type="button" onClick={signOutEverywhere} disabled={signingOut}
              className="rounded-lg border border-border px-4 py-2 text-sm font-medium disabled:opacity-60">
              {signingOut ? "Signing out..." : "Sign out of all devices"}
            </button>
            <button type="button" onClick={() => void loadSessions()}
              className="text-sm font-medium text-muted-foreground underline-offset-4 hover:underline">
              Refresh
            </button>
          </div>
          <p className="pt-1 text-xs text-muted-foreground">
            Every sign-in lasts 12 hours, after which you sign in again with your password.
          </p>
        </CardContent>
      </Card>
    </>
  );
}
