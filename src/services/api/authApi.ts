import { PORTAL, apiClient, refreshSessionData, setApiClientSession } from "./apiClient";
import {
  LoginPayload,
  LoginResponseData,
  VerifyOtpPayload,
  VerifyOtpResponseData,
  ResendOtpPayload,
  SessionRestoreResponseData,
  ResetPasswordPayload,
  SetPasswordPayload,
  VerifyTokenResponse,
} from "../types/auth.types";
import { ApiResponse } from "../types/common.types";

/**
 * Authentication against the API.
 *
 * No function here returns or stores a token: the API delivers both the
 * access token and the refresh token as httpOnly cookies, so the browser
 * holds them and this code never sees them. What these calls hand back is the
 * `user` profile and the expiry hints the client uses to schedule its next
 * refresh.
 *
 * `setApiClientSession` records *who* is signed in, for cache partitioning
 * only. It is not a credential.
 */
export const authApi = {
  /**
   * Submits credentials and device ID to backend: POST /auth/login
   * If 2FA/OTP is required, returns verificationId and requiresOtp flag.
   */
  async login(payload: LoginPayload): Promise<LoginResponseData> {
    // `portal` is what stops an account that is not a Trainer from opening a
    // session here. The server refuses it outright rather than issuing a token
    // the browser then declines to render — so there is nothing to route around.
    const response = await apiClient.post<LoginResponseData | ApiResponse<LoginResponseData>>(
      "/auth/login",
      { ...payload, portal: PORTAL }
    );

    const data = (response.data as any)?.data || response.data;
    if (data?.user?.id) setApiClientSession(data.user.id);

    return data;
  },

  /**
   * Submits OTP code for 2FA verification: POST /auth/verify-otp
   */
  async verifyOtp(payload: VerifyOtpPayload): Promise<VerifyOtpResponseData> {
    const response = await apiClient.post<VerifyOtpResponseData | ApiResponse<VerifyOtpResponseData>>(
      "/auth/verify-otp",
      { ...payload, portal: PORTAL }
    );

    const data = (response.data as any)?.data || response.data;
    if (data?.user?.id) setApiClientSession(data.user.id);

    return data;
  },

  /**
   * Resends OTP code for pending verification: POST /auth/resend-otp
   */
  async resendOtp(payload: ResendOtpPayload): Promise<{ message: string; success?: boolean }> {
    const response = await apiClient.post<{ message: string; success?: boolean }>(
      "/auth/resend-otp",
      { verificationId: payload.verificationId }
    );
    return response.data;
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
   * Logs out from server: POST /auth/logout
   */
  async logout(): Promise<void> {
    try {
      await apiClient.post("/auth/logout", {});
    } finally {
      // The API clears both cookies in its response; this clears what the
      // client keeps — the recorded identity and its cached reads.
      setApiClientSession(null);
    }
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
