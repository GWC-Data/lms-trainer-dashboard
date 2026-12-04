"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Swal, { type SweetAlertOptions } from "sweetalert2";

/** Shared theme-styled SweetAlert2 modal matching #DE896A, #142B49, #FFFFFF and 8px radius. */
const THEME_CLASSES = {
  popup: "!rounded-[8px] !border !border-[#E5E7EB] !bg-white !p-5 !shadow-lg",
  title: "!p-0 !text-left !text-[16px] !font-semibold !leading-6 !text-[#142B49]",
  htmlContainer: "!m-0 !mt-1.5 !p-0 !text-left !text-[13px] !leading-[19px] !text-[#64748B]",
  actions: "!m-0 !mt-5 !flex !w-full !justify-end !gap-2.5",
  cancelButton:
    "inline-flex h-9 cursor-pointer items-center justify-center rounded-[6px] border border-[#CBD5E1] bg-white px-3.5 text-[13px] font-medium text-[#142B49] transition-colors hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]",
  confirmButton:
    "inline-flex h-9 cursor-pointer items-center justify-center rounded-[6px] bg-[#DE896A] px-3.5 text-[13px] font-medium text-white transition-colors hover:bg-[#ce7758] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]",
};

export async function waitForBodyPointerEvents(): Promise<void> {
  if (typeof document === "undefined") return;
  for (let i = 0; i < 15; i += 1) {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    if (document.body.style.pointerEvents !== "none") return;
  }
}

export function fireThemeAlert(options: SweetAlertOptions) {
  return Swal.fire({
    background: "#FFFFFF",
    color: "#142B49",
    width: 420,
    buttonsStyling: false,
    showClass: { popup: "" },
    hideClass: { popup: "" },
    customClass: THEME_CLASSES,
    ...options,
  });
}

/** Branded SweetAlert2 confirmation for a destructive action. Resolves true only when the user confirms. */
export async function confirmDestructiveAction({
  title,
  text,
  confirmLabel,
  cancelLabel = "Cancel",
}: {
  title: string;
  text: string;
  confirmLabel: string;
  cancelLabel?: string;
}): Promise<boolean> {
  const result = await fireThemeAlert({
    title,
    text,
    customClass: {
      ...THEME_CLASSES,
      confirmButton: THEME_CLASSES.confirmButton
        .replace("bg-[#DE896A]", "bg-[#DC2626]")
        .replace("hover:bg-[#ce7758]", "hover:bg-[#B91C1C]")
        .replace("ring-[#DE896A]", "ring-[#DC2626]"),
    },
    showCancelButton: true,
    confirmButtonText: confirmLabel,
    cancelButtonText: cancelLabel,
    reverseButtons: true,
    focusCancel: true,
  });
  return result.isConfirmed;
}

/**
 * Branded SweetAlert2 confirmation when leaving a form with unsaved changes.
 * Returns true if the user chooses "Discard changes", false for "Keep editing" or dismiss.
 */
export async function confirmDiscardChanges(): Promise<boolean> {
  const result = await fireThemeAlert({
    title: "Discard unsaved changes?",
    text: "You have unsaved changes. Leaving this page will discard your progress.",
    customClass: {
      ...THEME_CLASSES,
      // The destructive action is visually distinct from the safe "Keep editing" default.
      confirmButton: THEME_CLASSES.confirmButton
        .replace("bg-[#DE896A]", "bg-[#DC2626]")
        .replace("hover:bg-[#ce7758]", "hover:bg-[#B91C1C]")
        .replace("ring-[#DE896A]", "ring-[#DC2626]"),
    },
    showCancelButton: true,
    confirmButtonText: "Discard changes",
    cancelButtonText: "Keep editing",
    reverseButtons: true,
    focusCancel: true,
  });
  return result.isConfirmed;
}

/**
 * Intercepts in-app link navigation while `dirtyRef.current` is true and asks via SweetAlert2
 * instead of triggering native browser beforeunload or window.confirm alerts.
 */
export function useSweetLinkGuard(dirtyRef: { current: boolean }) {
  const router = useRouter();
  const promptingRef = useRef(false);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!dirtyRef.current || promptingRef.current || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;

      event.preventDefault();
      event.stopPropagation();
      promptingRef.current = true;
      void confirmDiscardChanges()
        .then((confirmed) => {
          if (confirmed) {
            dirtyRef.current = false;
            router.push(`${url.pathname}${url.search}${url.hash}`);
          }
        })
        .finally(() => {
          promptingRef.current = false;
        });
    };

    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
    };
  }, [dirtyRef, router]);
}

/**
 * Browser Back while a form is dirty. A history entry carrying the current Next.js state is pushed when the form
 * first becomes dirty; Back then lands on the same page, the (capture-phase) event is withheld from the router, and
 * SweetAlert2 asks. "Discard" clears the dirty state and goes back for real; "Keep editing" re-arms the guard.
 */
export function useBackNavigationGuard(dirty: boolean, dirtyRef: { current: boolean }) {
  const armedRef = useRef(false);
  const promptingRef = useRef(false);

  useEffect(() => {
    if (dirty && !armedRef.current) {
      armedRef.current = true;
      window.history.pushState(window.history.state, "", window.location.href);
    }
  }, [dirty]);

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      if (!armedRef.current || !dirtyRef.current) return;
      event.stopImmediatePropagation();
      if (promptingRef.current) return;
      promptingRef.current = true;
      void confirmDiscardChanges()
        .then((confirmed) => {
          if (confirmed) {
            dirtyRef.current = false;
            armedRef.current = false;
            window.history.back();
          } else {
            window.history.pushState(window.history.state, "", window.location.href);
          }
        })
        .finally(() => {
          promptingRef.current = false;
        });
    };
    window.addEventListener("popstate", onPopState, true);
    return () => window.removeEventListener("popstate", onPopState, true);
  }, [dirtyRef]);
}

/** Native tab-close / refresh / external-navigation prompt (the browser does not allow a custom dialog here). */
export function useBeforeUnloadGuard(dirtyRef: { current: boolean }) {
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirtyRef]);
}

/**
 * One call for a form page: SweetAlert2 guard for in-app links and browser Back, native prompt for tab close.
 * `setDirty` is referentially stable and safe to pass as the form's `onDirtyChange`.
 * `leave(path)` asks first when dirty, then navigates; `leaveClean(path)` navigates without asking (after saving).
 */
export function useLeaveGuard() {
  const router = useRouter();
  const dirtyRef = useRef(false);
  const leavingRef = useRef(false);
  const [dirty, setDirtyState] = useState(false);

  const setDirty = useCallback((next: boolean) => {
    dirtyRef.current = next;
    setDirtyState(next);
  }, []);

  useSweetLinkGuard(dirtyRef);
  useBackNavigationGuard(dirty, dirtyRef);
  useBeforeUnloadGuard(dirtyRef);

  const leave = useCallback(
    async (path: string, beforeNavigate?: () => void) => {
      if (leavingRef.current) return;
      if (dirtyRef.current) {
        leavingRef.current = true;
        try {
          if (!(await confirmDiscardChanges())) return;
        } finally {
          leavingRef.current = false;
        }
      }
      dirtyRef.current = false;
      beforeNavigate?.();
      router.push(path);
    },
    [router]
  );

  const leaveClean = useCallback(
    (path: string, refresh = false) => {
      dirtyRef.current = false;
      router.push(path);
      if (refresh) router.refresh();
    },
    [router]
  );

  return { dirtyRef, dirty, setDirty, leave, leaveClean };
}
