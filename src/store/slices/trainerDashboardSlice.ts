import { createSlice, createAsyncThunk, PayloadAction } from "@reduxjs/toolkit";
import { onDataChanged } from "@/lib/dataEvents";
import { clearSession } from "./authSlice";
import { getTrainerDashboardApi } from "@/services/api/trainerDashboardApi";
import { TrainerDashboardData } from "@/services/types/trainerDashboard.types";
import { ApiErrorInfo, ApiStateStatus } from "@/services/types/common.types";
import { categorizeApiError } from "@/services/api/apiClient";

export interface TrainerDashboardState {
  data: TrainerDashboardData | null;
  status: ApiStateStatus;
  error: ApiErrorInfo | null;
  lastFetched: number | null;
  isRefreshing: boolean;
}

const initialState: TrainerDashboardState = {
  data: null,
  status: "IDLE",
  error: null,
  lastFetched: null,
  isRefreshing: false,
};

// Any successful write makes the cached dashboard (sessions, attendance, evaluations) stale, so the next visit to the
// dashboard fetches again instead of showing figures from before the write. Reads alone never set this.
let dashboardStale = false;
if (typeof window !== "undefined") onDataChanged(() => { dashboardStale = true; });

export const fetchTrainerDashboardThunk = createAsyncThunk<
  TrainerDashboardData,
  boolean | undefined,
  { rejectValue: { status: ApiStateStatus; errorInfo: ApiErrorInfo } }
>(
  "trainerDashboard/fetch",
  async (force = false, { getState, rejectWithValue }) => {
    const state = (getState() as { trainerDashboard: TrainerDashboardState }).trainerDashboard;

    // Return cached data if not forcing and already successfully fetched within 60 seconds
    if (!force && !dashboardStale && state.data && state.status === "SUCCESS" && state.lastFetched) {
      const now = Date.now();
      if (now - state.lastFetched < 60000) {
        return state.data;
      }
    }

    dashboardStale = false;
    try {
      const response = await getTrainerDashboardApi();
      if (!response || !response.data) {
        throw new Error("Invalid dashboard response format");
      }
      return response.data;
    } catch (err: unknown) {
      const categorized = categorizeApiError(err, "/dashboard/overview");
      return rejectWithValue(categorized);
    }
  },
  {
    // A request already in flight (React Strict Mode runs effects twice; two components may ask) is not repeated.
    condition: (force, { getState }) => {
      const state = (getState() as { trainerDashboard: TrainerDashboardState }).trainerDashboard;
      return Boolean(force) || state.status !== "LOADING";
    },
  }
);

export const trainerDashboardSlice = createSlice({
  name: "trainerDashboard",
  initialState,
  reducers: {
    clearTrainerDashboard: (state) => {
      state.data = null;
      state.status = "IDLE";
      state.error = null;
      state.lastFetched = null;
      state.isRefreshing = false;
    },
  },
  extraReducers: (builder) => {
    builder
      // The cached dashboard belongs to the signed-in user: any end of session drops it.
      .addCase(clearSession, () => initialState)
      .addCase(fetchTrainerDashboardThunk.pending, (state, action) => {
        const isForceRefresh = Boolean(action.meta.arg);
        if (isForceRefresh) {
          state.isRefreshing = true;
        } else if (!state.data) {
          state.status = "LOADING";
        }
        state.error = null;
      })
      .addCase(fetchTrainerDashboardThunk.fulfilled, (state, action: PayloadAction<TrainerDashboardData>) => {
        state.data = action.payload;
        state.status = "SUCCESS";
        state.error = null;
        state.lastFetched = Date.now();
        state.isRefreshing = false;
      })
      .addCase(fetchTrainerDashboardThunk.rejected, (state, action) => {
        state.isRefreshing = false;
        if (action.payload) {
          state.status = action.payload.status;
          state.error = action.payload.errorInfo;
        } else {
          state.status = "SERVER_ERROR";
          state.error = {
            message: action.error.message || "Failed to load trainer dashboard",
            timestamp: new Date().toISOString(),
          };
        }
      });
  },
});

export const { clearTrainerDashboard } = trainerDashboardSlice.actions;
export default trainerDashboardSlice.reducer;
