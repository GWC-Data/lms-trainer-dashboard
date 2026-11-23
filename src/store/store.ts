import { configureStore } from "@reduxjs/toolkit";
import authReducer from "./slices/authSlice";
import uiReducer from "./slices/uiSlice";
import trainerDashboardReducer from "./slices/trainerDashboardSlice";

/**
 * Redux Store Factory for Next.js App Router.
 * NOTE: Serializable check is explicitly enabled to enforce clean, immutable,
 * serializable state across all slices. Never set serializableCheck: false globally.
 */
export const makeStore = () => {
  return configureStore({
    reducer: {
      auth: authReducer,
      ui: uiReducer,
      trainerDashboard: trainerDashboardReducer,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({
        serializableCheck: true,
      }),
  });
};

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];
