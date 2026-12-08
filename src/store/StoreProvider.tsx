"use client";

import React, { useRef, useEffect } from "react";
import { Provider } from "react-redux";
import { makeStore, AppStore } from "./store";
import {
  clearSession,
  consumeExplicitLogout,
  restoreSessionThunk,
} from "./slices/authSlice";
import IdleWatch from "./IdleWatch";
import { setOnTokenExpiredCallback } from "@/services/api/apiClient";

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

      // After an explicit logout redirect to /login, skip redundant /auth/refresh round-trip.
      if (consumeExplicitLogout()) {
        store.dispatch(clearSession());
      } else {
        // Attempt session restoration once on client mount via secure httpOnly cookie
        store.dispatch(restoreSessionThunk());
      }
    }
  }, []);

  // Re-validate session if browser restores an authenticated page from bfcache (e.g. Back after logout).
  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted && storeRef.current) {
        storeRef.current.dispatch(restoreSessionThunk());
      }
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  return (
    <Provider store={storeRef.current}>
      <IdleWatch />
      {children}
    </Provider>
  );
}
