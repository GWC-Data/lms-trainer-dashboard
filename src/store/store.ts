import { configureStore } from "@reduxjs/toolkit";
import type { BackendUser } from "@/services/types/auth.types";
import authReducer, { authStateFor } from "./slices/authSlice";
import uiReducer from "./slices/uiSlice";
import trainerDashboardReducer from "./slices/trainerDashboardSlice";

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
