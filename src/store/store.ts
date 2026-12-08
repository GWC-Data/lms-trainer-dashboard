import { configureStore } from "@reduxjs/toolkit";
import type { BackendUser } from "@/services/types/auth.types";
import authReducer, { authStateFor } from "./slices/authSlice";
import uiReducer from "./slices/uiSlice";
import trainerDashboardReducer from "./slices/trainerDashboardSlice";

/**
 * Redux Store Factory for Next.js App Router.
 * NOTE: Serializable check is explicitly enabled to enforce clean, immutable,
 * serializable state across all slices. Never set serializableCheck: false globally.
 *
 * `user` is the signed-in user the root layout loaded on the server for this page load (null when signed out):
 * the auth slice starts from it.
 */
export const makeStore = (user: BackendUser | null = null) => {
  return configureStore({
    reducer: {
      auth: authReducer,
      ui: uiReducer,
      trainerDashboard: trainerDashboardReducer,
    },
    preloadedState: { auth: authStateFor(user) },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({
        serializableCheck: true,
      }),
  });
};

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];
