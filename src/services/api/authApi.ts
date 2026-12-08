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
    // The API clears both cookies in its response; this clears what the
    // client keeps — the recorded identity and its cached reads.
    setApiClientSession(null);
  }
}

/**
 * Authentication, through this dashboard's own server.
 *
 * No function here returns or stores a token or a user: sign-in, refresh and
 * sign-out run on the dashboard's server (src/app/api/v1/auth), which passes
 * the API's httpOnly cookies through. The signed-in user is loaded on the
 * server with each page load and handed to the store.
 *
 * `setApiClientSession` records *who* is signed in, for cache partitioning
 * only. It is not a credential.
 */
export const authApi = {
  /**
   * Signs in with email, password and device ID: POST /api/v1/auth/login.
   *
   * The server adds `portal: "TRAINER"`, so an account that is not a Trainer
   * is refused before a session exists. A success sets the cookies and says
   * only where to go; the caller opens that page with a full load, which
   * brings the user with it. A response without `redirectTo` is treated as a
   * failure rather than leaving the sign-in form waiting.
   */
  async login(payload: LoginPayload): Promise<LoginResult> {
    const response = await apiClient.post<ApiResponse<LoginResult>>("/auth/login", payload);

    const data = response.data?.data;
    if (!data?.redirectTo) {
      throw new Error("Sign-in did not complete. Please try again.");
    }
    return data;
  },

  /**
   * Logs out from server: POST /api/v1/auth/logout (bounded by a hard 2000 ms timeout)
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
