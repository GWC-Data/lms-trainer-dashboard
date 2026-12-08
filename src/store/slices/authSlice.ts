import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { broadcastSignOut, clearStoredActivity } from "@/lib/idleSession";
import { BackendUser, LoginPayload } from "@/services/types/auth.types";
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
  isLoggingOut: boolean;
  error: ApiErrorInfo | null;
}

/**
 * The store's starting auth state for the user the server loaded for this page (or null).
 *
 * The session is known before the first render — the root layout reads it on the server — so there is no
 * "still finding out" state: the tab starts signed in or signed out.
 */
export const authStateFor = (user: BackendUser | null): AuthState => ({
  user,
  isAuthenticated: Boolean(user),
  status: user ? "SUCCESS" : "UNAUTHENTICATED",
  isLoggingOut: false,
  error: null,
});

/**
 * Signs in through the dashboard's server. Resolves with where to go next; the caller opens it with a full page
 * load so the root layout loads the new session on the server. Nothing about the user is returned or stored here.
 */
export const loginThunk = createAsyncThunk(
  "auth/login",
  async (payload: LoginPayload, { rejectWithValue }) => {
    try {
      const result = await authApi.login(payload);
      // A new session starts its idle countdown now. A last-activity moment left behind by a session that ended
      // while no tab was open (browser closed) would otherwise time this one out as soon as the next page starts.
      clearStoredActivity();
      return result;
    } catch (err) {
      const { errorInfo } = categorizeApiError(err, "/auth/login");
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
  initialState: authStateFor(null),
  reducers: {
    clearSession: (state) => {
      state.user = null;
      state.isAuthenticated = false;
      state.status = "UNAUTHENTICATED";
      state.error = null;
      state.isLoggingOut = false;
      setApiClientSession(null);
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
    // Success: the cookies are set and the page is about to be replaced by a full load of `redirectTo`, which
    // seeds the store with the session from the server. Status stays LOADING so the form stays busy until then.
    builder.addCase(loginThunk.fulfilled, (state) => {
      state.error = null;
    });
    builder.addCase(loginThunk.rejected, (state, action) => {
      state.status = "UNAUTHENTICATED";
      state.error = action.payload as ApiErrorInfo;
    });

    // Explicit logout: flag it so the UI can show progress while POST /auth/logout runs.
    builder.addCase(logoutThunk.pending, (state) => {
      state.isLoggingOut = true;
    });
  },
});

export const { clearSession, resetAuthError } = authSlice.actions;
export default authSlice.reducer;
