"use client";

import * as React from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

function useIsDesktop(query = "(min-width: 640px)"): boolean {
  // Default to desktop for SSR / first paint so the compact toolbar never flashes empty.
  const [matches, setMatches] = React.useState(true);
  React.useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);
  return matches;
}

/**
 * Filter group for list toolbars.
 *  - 640px and up: the existing compact, wrapping row of controls (children) plus the trailing action.
 *  - Below 640px: a single "Filters" button that opens the same controls in a popover, with an
 *    active-filter badge. Filter state and handlers stay with the page; only the presentation changes.
 */
export function ResponsiveFilters({
  children,
  trailing,
  activeCount = 0,
  active,
  className = "",
}: {
  children: React.ReactNode;
  /** Always-visible action next to the filters (for example the refresh button). */
  trailing?: React.ReactNode;
  activeCount?: number;
  /** Use instead of `activeCount` when only a yes/no is known. */
  active?: boolean;
  className?: string;
}) {
  const isDesktop = useIsDesktop();

  if (isDesktop) {
    return (
      <div className={`flex flex-wrap items-center gap-2.5 lg:shrink-0 ${className}`}>
        {children}
        {trailing}
      </div>
    );
  }

  const showBadge = activeCount > 0 || active;

  return (
    <div className="flex items-center gap-2">
      <Popover>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" className="flex-1 gap-2 text-[13px] font-medium">
            <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Filters</span>
            {showBadge && (
              <span
                className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#DE896A] px-1.5 text-[11px] font-semibold leading-none text-white"
                aria-label={activeCount > 0 ? `${activeCount} active filters` : "Filters active"}
              >
                {activeCount > 0 ? activeCount : "•"}
              </span>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-[min(calc(100vw-2rem),360px)] space-y-2.5 p-3"
          onInteractOutside={(event) => {
            // Dropdown option lists render in their own portal; picking an option must not close the panel.
            const target = event.target;
            if (target instanceof Element && target.closest('[data-select-portal="true"]')) {
              event.preventDefault();
            }
          }}
        >
          {children}
        </PopoverContent>
      </Popover>
      {trailing}
    </div>
  );
}
