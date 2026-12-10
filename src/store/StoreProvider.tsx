"use client";

import React, { useRef, useEffect } from "react";
import { Provider } from "react-redux";
import { makeStore, AppStore } from "./store";
import { clearSession } from "./slices/authSlice";
import IdleWatch from "./IdleWatch";
import { setApiClientSession, setOnTokenExpiredCallback } from "@/services/api/apiClient";
import type { BackendUser } from "@/services/types/auth.types";

interface StoreProviderProps {
  user: BackendUser | null;
  children: React.ReactNode;
}

export default function StoreProvider({ user, children }: StoreProviderProps) {
  const storeRef = useRef<AppStore>();

  if (!storeRef.current) {
    storeRef.current = makeStore(user);
    if (typeof window !== "undefined") setApiClientSession(user?.id ?? null);
  }

  useEffect(() => {
    const store = storeRef.current;
    if (!store) return;
    setOnTokenExpiredCallback(() => {
      store.dispatch(clearSession());
    });
  }, []);

  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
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
