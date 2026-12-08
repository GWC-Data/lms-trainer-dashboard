import { PORTAL, apiClient, refreshSessionData, setApiClientSession } from "./apiClient";
import {
  LoginPayload,
  LoginResponseData,
  SessionRestoreResponseData,
  ResetPasswordPayload,
  SetPasswordPayload,
  VerifyTokenResponse,
} from "../types/auth.types";
import { ApiResponse } from "../types/common.types";

const LOGOUT_TIMEOUT_MS = 2000;

async function postLogoutWithTimeout(endpoint: "/auth/logout" | "/auth/logout-all"): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LOGOUT_TIMEOUT_MS);
  try {
    await apiClient.post(endpoint, {}, { signal: controller.signal, timeout: LOGOUT_TIMEOUT_MS });
  } finally {
    clearTimeout(timer);
    // The API clears both cookies in its response; this clears what the
    // client keeps — the recorded identity and its cached reads.
    setApiClientSession(null);
  }
}

/**
 * Authentication against the API.
 *
 * No function here returns or stores a token: the API delivers both the
 * access token and the refresh token as httpOnly cookies, so the browser
 * holds them and this code never sees them. What these calls hand back is the
 * `user` profile.
 *
 * `setApiClientSession` records *who* is signed in, for cache partitioning
 * only. It is not a credential.
 */
export const authApi = {
  /**
   * Signs in with email, password and device ID: POST /auth/login.
   *
   * A successful response is the session itself — the API has already set the
   * cookies — so the `user` it returns is all there is to keep. A response with
   * no `user` is not a session and is treated as a failure, the same as
   * `restoreSession`, rather than leaving the sign-in form waiting.
   */
  async login(payload: LoginPayload): Promise<LoginResponseData> {
    // `portal` is what stops an account that is not a Trainer from opening a
    // session here. The server refuses it outright rather than issuing a token
    // the browser then declines to render — so there is nothing to route around.
    const response = await apiClient.post<ApiResponse<LoginResponseData>>(
      "/auth/login",
      { ...payload, portal: PORTAL }
    );

    const data = response.data?.data;
    if (!data?.user) {
      throw new Error("Sign-in did not complete. Please try again.");
    }

    setApiClientSession(data.user.id);
    return data;
  },

  /**
   * Restore a session from the httpOnly cookies: POST /auth/refresh.
   *
   * On success the API has replaced both cookies and the browser has already
   * swapped them in, so the only thing worth reading out of the response is
   * the profile. A response with no `user` is not a session — treated as a
   * failure rather than leaving the app half signed in.
   */
  async restoreSession(): Promise<SessionRestoreResponseData> {
    const data = await refreshSessionData<SessionRestoreResponseData>();

    if (!data?.user) {
      throw new Error("Invalid session restore response from server");
    }

    setApiClientSession(data.user.id ?? null);
    return data;
  },

  /**
   * Logs out from server: POST /auth/logout (bounded by a hard 2000 ms timeout)
   */
  async logout(): Promise<void> {
    await postLogoutWithTimeout("/auth/logout");
  },

  /**
   * Logs out from all devices on server: POST /auth/logout-all (bounded by a hard 2000 ms timeout)
   */
  async logoutAll(): Promise<void> {
    await postLogoutWithTimeout("/auth/logout-all");
  },

  /**
   * Requests password reset email: POST /auth/forgot-password
   */
  async forgotPassword(email: string): Promise<{ success: boolean; message: string }> {
    const response = await apiClient.post<{ success: boolean; message: string }>(
      "/auth/forgot-password",
      {
        email: email.trim().toLowerCase(),
        appType: "trainer",
      }
    );
    return response.data;
  },

  /**
   * Verifies password reset token from email link: GET /auth/reset-password/verify
   */
  async verifyResetToken(token: string): Promise<VerifyTokenResponse> {
    const response = await apiClient.get<VerifyTokenResponse>(
      "/auth/reset-password/verify",
      {
        params: { token },
      }
    );
    return response.data;
  },

  /**
   * Submits new password using verified reset token: POST /auth/reset-password
   */
  async resetPassword(payload: ResetPasswordPayload): Promise<{ success: boolean; message: string }> {
    const response = await apiClient.post<{ success: boolean; message: string }>(
      `/auth/reset-password?token=${encodeURIComponent(payload.token)}`,
      {
        newPassword: payload.newPassword,
        token: payload.token,
      }
    );
    return response.data;
  },

  /**
   * Verifies account activation / invite token: GET /set-password/verify
   */
  async verifySetupToken(token: string, email?: string): Promise<VerifyTokenResponse> {
    const response = await apiClient.get<VerifyTokenResponse>(
      "/auth/accept-invite/verify",
      {
        params: {
          token,
          ...(email ? { email: email.trim().toLowerCase() } : {}),
        },
      }
    );
    return response.data;
  },

  /**
   * Activates account by setting initial password: POST /set-password
   */
  async setPassword(payload: SetPasswordPayload): Promise<{ success: boolean; message: string }> {
    const response = await apiClient.post<{ success: boolean; message: string }>(
      `/auth/accept-invite?token=${encodeURIComponent(payload.token)}`,
      {
        newPassword: payload.newPassword,
        token: payload.token,
      }
    );
    return response.data;
  },
};
