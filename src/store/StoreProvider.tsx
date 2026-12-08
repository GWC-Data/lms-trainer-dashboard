"use client";

import React, { useRef, useEffect } from "react";
import { Provider } from "react-redux";
import { makeStore, AppStore } from "./store";
import { clearSession } from "./slices/authSlice";
import IdleWatch from "./IdleWatch";
import { setApiClientSession, setOnTokenExpiredCallback } from "@/services/api/apiClient";
import type { BackendUser } from "@/services/types/auth.types";

interface StoreProviderProps {
  /** The signed-in user, loaded on the server for this page load (root layout), or null. */
  user: BackendUser | null;
  children: React.ReactNode;
}

export default function StoreProvider({ user, children }: StoreProviderProps) {
  const storeRef = useRef<AppStore>();

  if (!storeRef.current) {
    // The session is known before the first render: the store starts signed in (or out) with no refresh call.
    storeRef.current = makeStore(user);
    // The request caches are partitioned by user id. Recorded here, during the first render, so it is in place
    // before any child's effect issues a request. Browser only: on the server this module state would be shared
    // between requests.
    if (typeof window !== "undefined") setApiClientSession(user?.id ?? null);
  }

  useEffect(() => {
    const store = storeRef.current;
    if (!store) return;
    // A refresh the server refused (401, or 403 for another dashboard's cookie) ends this tab's session.
    setOnTokenExpiredCallback(() => {
      store.dispatch(clearSession());
    });
  }, []);

  // A page restored from the back/forward cache (e.g. Back after signing out) shows the session it was left with.
  // Reload it, so the middleware and the root layout decide again from the cookies as they are now.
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
