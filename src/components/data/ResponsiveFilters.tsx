"use client";

import * as React from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

function useIsDesktop(query = "(min-width: 640px)"): boolean {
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

export function ResponsiveFilters({
  children,
  trailing,
  activeCount = 0,
  active,
  className = "",
}: {
  children: React.ReactNode;
  trailing?: React.ReactNode;
  activeCount?: number;
  active?: boolean;
  className?: string;
}) {
  const isDesktop = useIsDesktop();
  const items = React.Children.toArray(children);
  const tail = items.length ? items[items.length - 1] : undefined;
  const rest = items.slice(0, -1);

  if (isDesktop) {
    return (
      <div className={`contents ${className}`}>
        {rest}
        {tail !== undefined || trailing ? (
          <div className="flex shrink-0 items-center gap-3">
            {tail}
            {trailing}
          </div>
        ) : null}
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
