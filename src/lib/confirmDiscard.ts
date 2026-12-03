"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Swal, { type SweetAlertOptions } from "sweetalert2";

/** Shared theme-styled SweetAlert2 modal matching #DE896A, #142B49, #FFFFFF and 8px radius. */
export function fireThemeAlert(options: SweetAlertOptions) {
  return Swal.fire({
    background: "#FFFFFF",
    color: "#142B49",
    width: 420,
    buttonsStyling: false,
    showClass: { popup: "" },
    hideClass: { popup: "" },
    customClass: {
      popup: "!rounded-[8px] !border !border-[#E5E7EB] !bg-white !p-5 !shadow-lg",
      title: "!p-0 !text-left !text-[16px] !font-semibold !leading-6 !text-[#142B49]",
      htmlContainer: "!m-0 !mt-1.5 !p-0 !text-left !text-[13px] !leading-[19px] !text-[#64748B]",
      actions: "!m-0 !mt-5 !flex !w-full !justify-end !gap-2.5",
      cancelButton:
        "inline-flex h-9 cursor-pointer items-center justify-center rounded-[6px] border border-[#CBD5E1] bg-white px-3.5 text-[13px] font-medium text-[#142B49] transition-colors hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]",
      confirmButton:
        "inline-flex h-9 cursor-pointer items-center justify-center rounded-[6px] bg-[#DE896A] px-3.5 text-[13px] font-medium text-white transition-colors hover:bg-[#ce7758] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]",
    },
    ...options,
  });
}

/**
 * Branded SweetAlert2 confirmation when leaving a form with unsaved changes.
 * Returns true if the user chooses "Discard changes", false for "Keep editing" or dismiss.
 */
export async function confirmDiscardChanges(): Promise<boolean> {
  const result = await fireThemeAlert({
    title: "Discard unsaved changes?",
    text: "Your changes have not been saved. Are you sure you want to leave this page?",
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
