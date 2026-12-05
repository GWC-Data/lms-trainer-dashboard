"use client";

import React, { useRef, useEffect } from "react";
import { Provider } from "react-redux";
import { makeStore, AppStore } from "./store";
import { restoreSessionThunk } from "./slices/authSlice";
import IdleWatch from "./IdleWatch";
import { setOnTokenExpiredCallback } from "@/services/api/apiClient";
import { clearSession } from "./slices/authSlice";

interface StoreProviderProps {
  children: React.ReactNode;
}

export default function StoreProvider({ children }: StoreProviderProps) {
  const storeRef = useRef<AppStore>();
  const restorationStarted = useRef(false);

  if (!storeRef.current) {
    storeRef.current = makeStore();
  }

  useEffect(() => {
    if(restorationStarted.current)return;
    restorationStarted.current=true;
    if (storeRef.current) {
      const store = storeRef.current;

      // Register token expiration callback to synchronize Redux state
      setOnTokenExpiredCallback(() => {
        store.dispatch(clearSession());
      });

      // Attempt session restoration once on client mount via secure httpOnly cookie
      store.dispatch(restoreSessionThunk());
    }
  }, []);

  return (
    <Provider store={storeRef.current}>
      <IdleWatch />
      {children}
    </Provider>
  );
}
