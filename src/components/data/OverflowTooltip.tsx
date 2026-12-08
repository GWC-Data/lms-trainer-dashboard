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

export function OverflowTooltip({
  text,
  className,
  children,
}: {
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
