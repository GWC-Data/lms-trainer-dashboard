import { apiClient, setApiClientToken } from "./apiClient";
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
 * Real API authentication service connecting to verified backend endpoints.
 * All tokens are managed strictly in-memory and via secure httpOnly cookies.
 */
export const authApi = {
  /**
   * Submits credentials and device ID to backend: POST /auth/login
   * If 2FA/OTP is required, returns verificationId and requiresOtp flag.
   */
  async login(payload: LoginPayload): Promise<LoginResponseData> {
    const response = await apiClient.post<LoginResponseData | ApiResponse<LoginResponseData>>(
      "/auth/login",
      payload
    );

    const data = (response.data as any)?.data || response.data;
    if (data?.accessToken) {
      setApiClientToken(data.accessToken);
    }

    return data;
  },

  /**
   * Submits OTP code for 2FA verification: POST /auth/verify-otp
   */
  async verifyOtp(payload: VerifyOtpPayload): Promise<VerifyOtpResponseData> {
    const response = await apiClient.post<VerifyOtpResponseData | ApiResponse<VerifyOtpResponseData>>(
      "/auth/verify-otp",
      payload
    );

    const data = (response.data as any)?.data || response.data;
    if (data?.accessToken) {
      setApiClientToken(data.accessToken);
    }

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
   * Restores session using the secure httpOnly refreshToken cookie via POST /auth/refresh-token.
   * If cookie is valid, issues fresh in-memory accessToken and user profile.
   */
  async restoreSession(): Promise<SessionRestoreResponseData> {
    const response = await apiClient.post<SessionRestoreResponseData | ApiResponse<SessionRestoreResponseData>>(
      "/auth/refresh-token",
      {}
    );

    const data = (response.data as any)?.data || response.data;
    const accessToken = data?.accessToken;
    const user = data?.user;

    if (!accessToken || !user) {
      throw new Error("Invalid session restore response from server");
    }

    setApiClientToken(accessToken);
    return data;
  },

  /**
   * Logs out from server: POST /auth/logout
   */
  async logout(): Promise<void> {
    try {
      await apiClient.post("/auth/logout", {});
    } finally {
      setApiClientToken(null);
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
      "/set-password/verify",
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
      `/set-password?token=${encodeURIComponent(payload.token)}`,
      {
        newPassword: payload.newPassword,
        password: payload.newPassword,
        token: payload.token,
        ...(payload.email ? { email: payload.email.trim().toLowerCase() } : {}),
      }
    );
    return response.data;
  },
};
