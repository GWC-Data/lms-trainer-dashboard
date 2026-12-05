"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { PageLoader } from "@/components/ui/PageLoader";
import { useAppDispatch } from "@/store/hooks";
import { restoreSessionThunk } from "@/store/slices/authSlice";

/** After this long the loader says so; the sign-in request itself is never cancelled. */
const SLOW_AFTER_MS = 8000;

/**
 * The workspace loader for session bootstrap. A UI-only timer reveals "Taking longer than usual…" with Retry and
 * "Go to login" after ~8 s. It never aborts the refresh request (aborting a rotating refresh token after the server
 * has rotated it replays the old token and ends the session): Retry joins the refresh already in flight, and a 401
 * still sends the visitor to /login straight away through the auth state.
 */
export function SessionLoader({ label }: { label: string }) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <>
      <PageLoader label={label} />
      {slow && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-0 bottom-10 z-20 mx-auto flex w-[calc(100%-2rem)] max-w-[420px] flex-col items-center gap-3 rounded-[10px] border border-[#E5E7EB] bg-white p-4 text-center shadow-[0_4px_20px_-4px_rgba(20,43,73,0.12)]"
        >
          <p className="text-[14px] font-medium text-[#142B49]">Taking longer than usual…</p>
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
            <Button type="button" onClick={() => void dispatch(restoreSessionThunk())} className="h-10 rounded-[6px] px-4 text-[14px] font-medium">
              Retry
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => router.push("/login")}
              className="h-10 rounded-[6px] px-4 text-[14px] font-medium"
            >
              Go to login
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
