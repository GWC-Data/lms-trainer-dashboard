"use client";

import * as React from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const isOverflowing = (root: HTMLElement): boolean => {
  const check = (el: HTMLElement) => el.scrollWidth > el.clientWidth + 1;
  if (check(root)) return true;
  const nodes = root.querySelectorAll<HTMLElement>("*");
  for (let i = 0; i < nodes.length; i += 1) {
    if (check(nodes[i])) return true;
  }
  return false;
};

/**
 * Single tooltip mechanism for truncated table-cell content.
 * Uses the shared shadcn/Radix Tooltip and only opens when the cell content actually overflows,
 * so native `title` attributes and AG Grid's built-in tooltips are not needed (and must not be combined with it).
 */
export function OverflowTooltip({
  text,
  className,
  children,
}: {
  /** Full value to display; falls back to the rendered text of the cell. */
  text?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [open, setOpen] = React.useState(false);
  const [content, setContent] = React.useState("");

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setOpen(false);
      return;
    }
    const el = ref.current;
    if (!el || !isOverflowing(el)) return;
    const value =
      text?.trim() ||
      el.innerText
        .split("\n")
        .map((part) => part.trim())
        .filter(Boolean)
        .join(" · ");
    if (!value) return;
    setContent(value);
    setOpen(true);
  };

  React.useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    // Also close when the user starts interacting elsewhere (e.g. opens a filter dropdown), so a
    // stale hover tooltip never sits on top of an open menu.
    window.addEventListener("scroll", close, true);
    window.addEventListener("pointerdown", close, true);
    window.addEventListener("keydown", close, true);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("pointerdown", close, true);
      window.removeEventListener("keydown", close, true);
    };
  }, [open]);

  return (
    <Tooltip delayDuration={350} open={open} onOpenChange={handleOpenChange}>
      <TooltipTrigger asChild>
        <div ref={ref} className={className}>
          {children}
        </div>
      </TooltipTrigger>
      {open && content ? <TooltipContent className="max-w-[320px]">{content}</TooltipContent> : null}
    </Tooltip>
  );
}
