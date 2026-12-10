import { apiClient, setApiClientSession } from "./apiClient";
import {
  LoginPayload,
  LoginResult,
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
    setApiClientSession(null);
  }
}

export const authApi = {
  async login(payload: LoginPayload): Promise<LoginResult> {
    const response = await apiClient.post<ApiResponse<LoginResult>>("/auth/login", payload);

    const data = response.data?.data;
    if (!data?.redirectTo) {
      throw new Error("Sign-in did not complete. Please try again.");
    }
    return data;
  },

  async logout(): Promise<void> {
    await postLogoutWithTimeout("/auth/logout");
  },

  async logoutAll(): Promise<void> {
    await postLogoutWithTimeout("/auth/logout-all");
  },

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

  async verifyResetToken(token: string): Promise<VerifyTokenResponse> {
    const response = await apiClient.get<VerifyTokenResponse>(
      "/auth/reset-password/verify",
      {
        params: { token },
      }
    );
    return response.data;
  },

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
