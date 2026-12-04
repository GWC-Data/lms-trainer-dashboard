import { createSlice, createAsyncThunk, PayloadAction } from "@reduxjs/toolkit";
import {
  BackendUser,
  LoginPayload,
  VerifyOtpPayload,
  LoginResponseData,
  VerifyOtpResponseData,
  SessionRestoreResponseData,
} from "@/services/types/auth.types";
import { ApiErrorInfo, ApiStateStatus } from "@/services/types/common.types";
import { authApi } from "@/services/api/authApi";
import { categorizeApiError, setApiClientToken } from "@/services/api/apiClient";

export interface AuthState {
  user: BackendUser | null;
  accessToken: string | null;
  status: ApiStateStatus | "OTP_REQUIRED";
  isBootstrapping: boolean;
  isLoggingOut: boolean;
  requiresOtp: boolean;
  verificationId: string | null;
  error: ApiErrorInfo | null;
}

const initialState: AuthState = {
  user: null,
  accessToken: null,
  status: "IDLE",
  isBootstrapping: true,
  isLoggingOut: false,
  requiresOtp: false,
  verificationId: null,
  error: null,
};

const LOGGED_OUT_STORAGE_KEY = "trainer.loggedOut";

/** Marks an explicit sign-out so the post-redirect /login mount skips redundant refresh calls. */
export function markExplicitLogout(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(LOGGED_OUT_STORAGE_KEY, "1");
  } catch {
    // Ignore storage errors (e.g., restricted cookies/storage mode)
  }
}

/** Reads and clears the one-shot explicit sign-out marker on client startup. */
export function consumeExplicitLogout(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const active = window.sessionStorage.getItem(LOGGED_OUT_STORAGE_KEY) === "1";
    if (active) {
      window.sessionStorage.removeItem(LOGGED_OUT_STORAGE_KEY);
    }
    return active;
  } catch {
    return false;
  }
}

/**
 * Normalizes backend user profile ensuring fullName is computed from firstName and lastName.
 */
export const normalizeUser = (user: BackendUser): BackendUser => {
  // v1 returns snake_case profile fields (first_name, last_name); accept both.
  const raw = user as any;
  const firstName = user.firstName ?? raw.first_name;
  const lastName = user.lastName ?? raw.last_name;
  const computedFullName =
    user.fullName ||
    [firstName, lastName].filter(Boolean).join(" ") ||
    user.name ||
    user.email;

  return {
    ...user,
    firstName,
    lastName,
    fullName: computedFullName,
  };
};

export const loginThunk = createAsyncThunk(
  "auth/login",
  async (payload: LoginPayload, { rejectWithValue }) => {
    try {
      const response = await authApi.login(payload);
      return response;
    } catch (err) {
      const { errorInfo } = categorizeApiError(err, "/auth/login");
      return rejectWithValue(errorInfo);
    }
  }
);

export const verifyOtpThunk = createAsyncThunk(
  "auth/verifyOtp",
  async (payload: VerifyOtpPayload, { rejectWithValue }) => {
    try {
      const response = await authApi.verifyOtp(payload);
      return response;
    } catch (err) {
      const { errorInfo } = categorizeApiError(err, "/auth/verify-otp");
      return rejectWithValue(errorInfo);
    }
  }
);

export const restoreSessionThunk = createAsyncThunk(
  "auth/restoreSession",
  async (_, { rejectWithValue }) => {
    try {
      const data = await authApi.restoreSession();
      /*
       * The refresh cookie is host-only ("localhost") and browsers ignore the port,
       * so the Trainee and Admin dashboards' cookies reach this app too.
       *
       * The server now settles that: restoreSession sends `portal: "TRAINER"` and
       * a session belonging to another dashboard comes back as a 403 without being
       * rotated, so the dashboard that owns it is unaffected. What remains here is
       * a check against sessions created before that shipped — notably the
       * administrator sessions this portal used to accept. The token is dropped
       * locally and /auth/logout is deliberately NOT called, because the session
       * may still be in legitimate use elsewhere.
       */
      const restoredRole = String((data.user as { role?: unknown } | undefined)?.role ?? "").toUpperCase();
      if (restoredRole && restoredRole !== "TRAINER") {
        setApiClientToken(null);
        return rejectWithValue({ foreignRole: true } as never);
      }
      return data;
    } catch (err) {
      const { errorInfo } = categorizeApiError(err, "/auth/refresh");
      return rejectWithValue(errorInfo);
    }
  }
);

export interface LogoutOptions {
  allDevices?: boolean;
  redirect?: boolean;
}

export const logoutThunk = createAsyncThunk(
  "auth/logout",
  async (options: LogoutOptions | undefined, { dispatch }) => {
    const shouldRedirect = options?.redirect !== false;
    try {
      if (options?.allDevices) {
        await authApi.logoutAll();
      } else {
        await authApi.logout();
      }
    } catch {
      // Never block client sign-out if /auth/logout fails, returns 401, or hits the 2s timeout.
    } finally {
      setApiClientToken(null);
      if (shouldRedirect && typeof window !== "undefined") {
        markExplicitLogout();
        window.addEventListener("pagehide", () => dispatch(authSlice.actions.clearSession()), {
          once: true,
        });
        window.location.replace("/login");
      } else {
        dispatch(authSlice.actions.clearSession());
      }
    }
  }
);

export const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setSession: (
      state,
      action: PayloadAction<{ user: BackendUser; accessToken: string }>
    ) => {
      state.user = normalizeUser(action.payload.user);
      state.accessToken = action.payload.accessToken;
      state.status = "SUCCESS";
      state.requiresOtp = false;
      state.verificationId = null;
      state.error = null;
      state.isBootstrapping = false;
      state.isLoggingOut = false;
      setApiClientToken(action.payload.accessToken);
    },
    clearSession: (state) => {
      state.user = null;
      state.accessToken = null;
      state.status = "UNAUTHENTICATED";
      state.requiresOtp = false;
      state.verificationId = null;
      state.error = null;
      state.isBootstrapping = false;
      state.isLoggingOut = false;
      setApiClientToken(null);
    },
    setBootstrapping: (state, action: PayloadAction<boolean>) => {
      state.isBootstrapping = action.payload;
    },
    resetAuthError: (state) => {
      state.error = null;
    },
    resetOtpState: (state) => {
      state.requiresOtp = false;
      state.verificationId = null;
      state.status = "IDLE";
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    // Login
    builder.addCase(loginThunk.pending, (state) => {
      state.status = "LOADING";
      state.error = null;
    });
    builder.addCase(loginThunk.fulfilled, (state, action: PayloadAction<LoginResponseData>) => {
      const data = action.payload;
      if (data?.requiresOtp && data.verificationId) {
        state.status = "OTP_REQUIRED";
        state.requiresOtp = true;
        state.verificationId = data.verificationId;
      } else if (data?.accessToken && data?.user) {
        state.user = normalizeUser(data.user);
        state.accessToken = data.accessToken;
        state.status = "SUCCESS";
        state.requiresOtp = false;
        state.verificationId = null;
        setApiClientToken(data.accessToken);
      }
    });
    builder.addCase(loginThunk.rejected, (state, action) => {
      state.status = "UNAUTHENTICATED";
      state.error = action.payload as ApiErrorInfo;
    });

    // Verify OTP
    builder.addCase(verifyOtpThunk.pending, (state) => {
      state.status = "LOADING";
      state.error = null;
    });
    builder.addCase(verifyOtpThunk.fulfilled, (state, action: PayloadAction<VerifyOtpResponseData>) => {
      const data = action.payload;
      if (data?.accessToken && data?.user) {
        state.user = normalizeUser(data.user);
        state.accessToken = data.accessToken;
        state.status = "SUCCESS";
        state.requiresOtp = false;
        state.verificationId = null;
        state.error = null;
        setApiClientToken(data.accessToken);
      }
    });
    builder.addCase(verifyOtpThunk.rejected, (state, action) => {
      state.status = "UNAUTHENTICATED";
      state.error = action.payload as ApiErrorInfo;
    });

    // Restore Session
    builder.addCase(restoreSessionThunk.pending, (state) => {
      state.isBootstrapping = true;
    });
    builder.addCase(restoreSessionThunk.fulfilled, (state, action: PayloadAction<SessionRestoreResponseData>) => {
      if (state.status === 'SUCCESS' && state.accessToken) { state.isBootstrapping=false; return; }
      const data = action.payload;
      state.user = normalizeUser(data.user);
      state.accessToken = data.accessToken;
      state.status = "SUCCESS";
      state.isBootstrapping = false;
      state.isLoggingOut = false;
      state.error = null;
      setApiClientToken(data.accessToken);
    });
    builder.addCase(restoreSessionThunk.rejected, (state) => {
      if (state.status === 'SUCCESS' && state.accessToken) { state.isBootstrapping=false; return; }
      state.user = null;
      state.accessToken = null;
      state.status = "UNAUTHENTICATED";
      state.isBootstrapping = false;
      state.isLoggingOut = false;
      setApiClientToken(null);
    });

    // Explicit Logout (keep in-memory access token until POST /auth/logout finishes in finally)
    builder.addCase(logoutThunk.pending, (state) => {
      state.isLoggingOut = true;
    });
  },
});

export const { setSession, clearSession, setBootstrapping, resetAuthError, resetOtpState } =
  authSlice.actions;
export default authSlice.reducer;
