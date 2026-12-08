"use client";

import React from "react";

import { IDLE_TIMEOUT_MS, clearStoredActivity, startIdleWatch } from "@/lib/idleSession";
import { useAppDispatch, useAppSelector } from "./hooks";
import { clearSession } from "./slices/authSlice";

const IdleWatch: React.FC = () => {
  const dispatch = useAppDispatch();
  const { status, isAuthenticated } = useAppSelector((state) => state.auth);
  const signedIn = status === "SUCCESS" && isAuthenticated;

  React.useEffect(() => {
    if (!signedIn) return;

    const watch = startIdleWatch({
      idleMs: IDLE_TIMEOUT_MS,
      onIdle: () => {
        clearStoredActivity();
        dispatch(clearSession());
      },
      onRemoteSignOut: () => dispatch(clearSession())
    });

    return () => watch.stop();
  }, [signedIn, dispatch]);

  return null;
};

export default IdleWatch;
