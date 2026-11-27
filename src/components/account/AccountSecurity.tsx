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
  const [sessionsError, setSessionsError] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  const loadSessions = useCallback(async () => {
    try {
      const res = await apiClient.get<{ data?: DeviceSession[] }>("/auth/sessions");
      setSessions(Array.isArray(res.data?.data) ? res.data.data : []);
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
          <CardDescription>Devices with an active session for this account.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {sessionsError && <p role="alert" className="text-sm text-red-600">{sessionsError}</p>}
          {sessions === null && !sessionsError && <p className="text-sm text-muted-foreground">Loading devices...</p>}
          {sessions?.length === 0 && <p className="text-sm text-muted-foreground">No active sessions.</p>}
          {sessions?.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm">
              <div>
                <p className="font-medium text-foreground">
                  {s.userAgent ? s.userAgent.slice(0, 80) : "Unknown device"}
                  {s.current ? " (this device)" : ""}
                </p>
                <p className="text-xs text-muted-foreground">
                  {s.ipAddress ? `${s.ipAddress} · ` : ""}
                  Last active {s.lastActiveAt ? new Date(s.lastActiveAt).toLocaleString() : "unknown"}
                </p>
              </div>
            </div>
          ))}
          <button type="button" onClick={signOutEverywhere} disabled={signingOut}
            className="rounded-lg border border-border px-4 py-2 text-sm font-medium disabled:opacity-60">
            {signingOut ? "Signing out..." : "Sign out of all devices"}
          </button>
        </CardContent>
      </Card>
    </>
  );
}
