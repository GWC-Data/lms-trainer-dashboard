import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { broadcastSignOut, clearStoredActivity } from "@/lib/idleSession";
import { BackendUser, LoginPayload } from "@/services/types/auth.types";
import { ApiErrorInfo, ApiStateStatus } from "@/services/types/common.types";
import { authApi } from "@/services/api/authApi";
import { categorizeApiError, setApiClientSession } from "@/services/api/apiClient";

export interface AuthState {
  user: BackendUser | null;
  isAuthenticated: boolean;
  status: ApiStateStatus;
  isLoggingOut: boolean;
  error: ApiErrorInfo | null;
}

export const authStateFor = (user: BackendUser | null): AuthState => ({
  user,
  isAuthenticated: Boolean(user),
  status: user ? "SUCCESS" : "UNAUTHENTICATED",
  isLoggingOut: false,
  error: null,
});

export const loginThunk = createAsyncThunk(
  "auth/login",
  async (payload: LoginPayload, { rejectWithValue }) => {
    try {
      const result = await authApi.login(payload);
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
    builder.addCase(loginThunk.pending, (state) => {
      state.status = "LOADING";
      state.error = null;
    });
    builder.addCase(loginThunk.fulfilled, (state) => {
      state.error = null;
    });
    builder.addCase(loginThunk.rejected, (state, action) => {
      state.status = "UNAUTHENTICATED";
      state.error = action.payload as ApiErrorInfo;
    });

    builder.addCase(logoutThunk.pending, (state) => {
      state.isLoggingOut = true;
    });
  },
});

export const { clearSession, resetAuthError } = authSlice.actions;
export default authSlice.reducer;
