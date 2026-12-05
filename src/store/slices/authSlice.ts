import { createSlice, createAsyncThunk, PayloadAction } from "@reduxjs/toolkit";
import { broadcastSignOut, clearStoredActivity } from "@/lib/idleSession";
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
import { categorizeApiError, setApiClientSession } from "@/services/api/apiClient";

export interface AuthState {
  user: BackendUser | null;
  /**
   * Whether this tab believes it holds a session.
   *
   * This replaces the `accessToken` field. There is no token here to store:
   * the API keeps both tokens in httpOnly cookies, so the store cannot read
   * one and must not pretend to. What every consumer actually asked the old
   * field was "are we signed in?", which is this boolean — and keeping a live
   * credential in Redux additionally exposed it to the devtools and to any
   * state snapshot.
   *
   * It is a belief, not proof: the cookies are the credential and the server
   * is the authority. `false` here means "do not draw signed-in screens".
   */
  isAuthenticated: boolean;
  status: ApiStateStatus | "OTP_REQUIRED";
  isBootstrapping: boolean;
  requiresOtp: boolean;
  verificationId: string | null;
  error: ApiErrorInfo | null;
}

const initialState: AuthState = {
  user: null,
  isAuthenticated: false,
  status: "IDLE",
  isBootstrapping: true,
  requiresOtp: false,
  verificationId: null,
  error: null,
};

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
       * administrator sessions this portal used to accept. The session is dropped
       * locally and /auth/logout is deliberately NOT called, because the session
       * may still be in legitimate use elsewhere.
       */
      const restoredRole = String((data.user as { role?: unknown } | undefined)?.role ?? "").toUpperCase();
      if (restoredRole && restoredRole !== "TRAINER") {
        setApiClientSession(null);
        return rejectWithValue({ foreignRole: true } as never);
      }
      return data;
    } catch (err) {
      const { errorInfo } = categorizeApiError(err, "/auth/refresh");
      return rejectWithValue(errorInfo);
    }
  }
);

export const logoutThunk = createAsyncThunk(
  "auth/logout",
  async (_, { dispatch }) => {
    try {
      await authApi.logout();
    } finally {
      // The cookies are gone browser-wide, so the other tabs are signed out
      // too - they just would not know until their next request. Telling them
      // now is what makes the sign-out look instant everywhere instead of
      // leaving a second tab showing a dashboard that no longer works.
      broadcastSignOut();
      clearStoredActivity();
      dispatch(authSlice.actions.clearSession());
    }
  }
);

export const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setSession: (state, action: PayloadAction<{ user: BackendUser }>) => {
      const normalized = normalizeUser(action.payload.user);
      state.user = normalized;
      state.isAuthenticated = true;
      state.status = "SUCCESS";
      state.requiresOtp = false;
      state.verificationId = null;
      state.error = null;
      state.isBootstrapping = false;
      setApiClientSession(normalized.id ?? null);
    },
    clearSession: (state) => {
      state.user = null;
      state.isAuthenticated = false;
      state.status = "UNAUTHENTICATED";
      state.requiresOtp = false;
      state.verificationId = null;
      state.error = null;
      state.isBootstrapping = false;
      setApiClientSession(null);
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
      } else if (data?.user) {
        const normalized = normalizeUser(data.user);
        state.user = normalized;
        state.isAuthenticated = true;
        state.status = "SUCCESS";
        state.requiresOtp = false;
        state.verificationId = null;
        setApiClientSession(normalized.id ?? null);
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
      if (data?.user) {
        const normalized = normalizeUser(data.user);
        state.user = normalized;
        state.isAuthenticated = true;
        state.status = "SUCCESS";
        state.requiresOtp = false;
        state.verificationId = null;
        state.error = null;
        setApiClientSession(normalized.id ?? null);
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
      if (state.status === 'SUCCESS' && state.isAuthenticated) { state.isBootstrapping=false; return; }
      const data = action.payload;
      const normalized = normalizeUser(data.user);
      state.user = normalized;
      state.isAuthenticated = true;
      state.status = "SUCCESS";
      state.isBootstrapping = false;
      state.error = null;
      setApiClientSession(normalized.id ?? null);
    });
    builder.addCase(restoreSessionThunk.rejected, (state) => {
      if (state.status === 'SUCCESS' && state.isAuthenticated) { state.isBootstrapping=false; return; }
      state.user = null;
      state.isAuthenticated = false;
      state.status = "UNAUTHENTICATED";
      state.isBootstrapping = false;
      setApiClientSession(null);
    });
  },
});

export const { setSession, clearSession, setBootstrapping, resetAuthError, resetOtpState } =
  authSlice.actions;
export default authSlice.reducer;
