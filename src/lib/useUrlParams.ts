"use client";

import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * Query-string state for a page: reads `?key=value` and writes changes with `router.replace` (no history entry, no scroll
 * jump), so a refresh or the browser's Back button keeps the selected tab and filters. Empty values drop the key.
 * Pages that use it must render inside a <Suspense> boundary (Next requirement for `useSearchParams`).
 */
export function useUrlParams() {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const get = useCallback((key: string) => search.get(key) ?? "", [search]);
  const set = useCallback(
    (updates: Record<string, string | undefined>) => {
      const next = new URLSearchParams(search.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, pathname, search]
  );
  return { get, set };
}
