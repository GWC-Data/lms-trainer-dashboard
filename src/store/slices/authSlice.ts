import { createSlice, createAsyncThunk, PayloadAction } from "@reduxjs/toolkit";
import { broadcastSignOut, clearStoredActivity } from "@/lib/idleSession";
import {
  BackendUser,
  LoginPayload,
  LoginResponseData,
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
  status: ApiStateStatus;
  isBootstrapping: boolean;
  isLoggingOut: boolean;
  error: ApiErrorInfo | null;
}

const initialState: AuthState = {
  user: null,
  isAuthenticated: false,
  status: "IDLE",
  isBootstrapping: true,
  isLoggingOut: false,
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
      // The cookies are gone browser-wide, so the other tabs are signed out
      // too - they just would not know until their next request. Telling them
      // now is what makes the sign-out look instant everywhere instead of
      // leaving a second tab showing a dashboard that no longer works.
      broadcastSignOut();
      clearStoredActivity();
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
    setSession: (state, action: PayloadAction<{ user: BackendUser }>) => {
      state.user = action.payload.user;
      state.isAuthenticated = true;
      state.status = "SUCCESS";
      state.error = null;
      state.isBootstrapping = false;
      state.isLoggingOut = false;
      setApiClientSession(action.payload.user.id ?? null);
    },
    clearSession: (state) => {
      state.user = null;
      state.isAuthenticated = false;
      state.status = "UNAUTHENTICATED";
      state.error = null;
      state.isBootstrapping = false;
      state.isLoggingOut = false;
      setApiClientSession(null);
    },
    setBootstrapping: (state, action: PayloadAction<boolean>) => {
      state.isBootstrapping = action.payload;
    },
    resetAuthError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    // Login
    builder.addCase(loginThunk.pending, (state) => {
      state.status = "LOADING";
      state.error = null;
    });
    // A successful sign-in is the session: the API has set the cookies and authApi.login only resolves with a `user`.
    builder.addCase(loginThunk.fulfilled, (state, action: PayloadAction<LoginResponseData>) => {
      const { user } = action.payload;
      state.user = user;
      state.isAuthenticated = true;
      state.status = "SUCCESS";
      state.error = null;
      setApiClientSession(user.id ?? null);
    });
    builder.addCase(loginThunk.rejected, (state, action) => {
      state.status = "UNAUTHENTICATED";
      state.error = action.payload as ApiErrorInfo;
    });

    // Restore Session
    builder.addCase(restoreSessionThunk.pending, (state) => {
      state.isBootstrapping = true;
    });
    builder.addCase(restoreSessionThunk.fulfilled, (state, action: PayloadAction<SessionRestoreResponseData>) => {
      if (state.status === 'SUCCESS' && state.isAuthenticated) { state.isBootstrapping=false; return; }
      const { user } = action.payload;
      state.user = user;
      state.isAuthenticated = true;
      state.status = "SUCCESS";
      state.isBootstrapping = false;
      state.isLoggingOut = false;
      state.error = null;
      setApiClientSession(user.id ?? null);
    });
    builder.addCase(restoreSessionThunk.rejected, (state) => {
      if (state.status === 'SUCCESS' && state.isAuthenticated) { state.isBootstrapping=false; return; }
      state.user = null;
      state.isAuthenticated = false;
      state.status = "UNAUTHENTICATED";
      state.isBootstrapping = false;
      state.isLoggingOut = false;
      setApiClientSession(null);
    });

    // Explicit logout: flag it so the UI can show progress while POST /auth/logout runs.
    builder.addCase(logoutThunk.pending, (state) => {
      state.isLoggingOut = true;
    });
  },
});

export const { setSession, clearSession, setBootstrapping, resetAuthError } = authSlice.actions;
export default authSlice.reducer;
