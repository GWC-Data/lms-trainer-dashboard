"use client";

import React from "react";

import { IDLE_TIMEOUT_MS, clearStoredActivity, startIdleWatch } from "@/lib/idleSession";
import { useAppDispatch, useAppSelector } from "./hooks";
import { clearSession } from "./slices/authSlice";

/**
 * Ends this dashboard's session after five hours with nothing happening.
 *
 * One countdown for the whole app, mounted once beside the store rather than
 * per screen — a timer per page is how a tab ends up keeping itself alive
 * because one route forgot to clear its interval.
 *
 * The server enforces the same window and will refuse the next request
 * whatever this does. This exists so the app stops showing a dashboard the
 * API has already closed, and so the other tabs of the same browser go with
 * it instead of each waiting to discover it alone.
 */
const IdleWatch: React.FC = () => {
  const dispatch = useAppDispatch();
  const { status, isAuthenticated } = useAppSelector((state) => state.auth);
  const signedIn = status === "SUCCESS" && isAuthenticated;

  React.useEffect(() => {
    if (!signedIn) return;

    const watch = startIdleWatch({
      idleMs: IDLE_TIMEOUT_MS,
      onIdle: () => {
        // The watch has already told the other tabs.
        clearStoredActivity();
        dispatch(clearSession());
      },
      // Another tab signed out deliberately: drop this tab's state too.
      onRemoteSignOut: () => dispatch(clearSession())
    });

    return () => watch.stop();
  }, [signedIn, dispatch]);

  return null;
};

export default IdleWatch;
