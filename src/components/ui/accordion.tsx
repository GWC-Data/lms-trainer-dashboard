"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface AccordionContextValue {
  openValues: string[];
  toggle: (value: string) => void;
}

const AccordionContext = React.createContext<AccordionContextValue | null>(null);
const ItemContext = React.createContext<{ value: string; isOpen: boolean } | null>(null);

export interface AccordionProps extends React.HTMLAttributes<HTMLDivElement> {
  type?: "single" | "multiple";
  defaultValue?: string | string[];
  collapsible?: boolean;
}

/** Accessible Shadcn-compatible Accordion built with React state and smooth height transition. */
export function Accordion({
  type = "single",
  defaultValue,
  collapsible = true,
  className,
  children,
  ...props
}: AccordionProps) {
  const [openValues, setOpenValues] = React.useState<string[]>(() => {
    if (!defaultValue) return [];
    return Array.isArray(defaultValue) ? defaultValue : [defaultValue];
  });

  const toggle = React.useCallback(
    (value: string) => {
      setOpenValues((prev) => {
        const isOpen = prev.includes(value);
        if (type === "single") {
          if (isOpen) return collapsible ? [] : prev;
          return [value];
        }
        return isOpen ? prev.filter((v) => v !== value) : [...prev, value];
      });
    },
    [type, collapsible]
  );

  return (
    <AccordionContext.Provider value={{ openValues, toggle }}>
      <div className={cn("w-full", className)} {...props}>
        {children}
      </div>
    </AccordionContext.Provider>
  );
}

export interface AccordionItemProps extends React.HTMLAttributes<HTMLDivElement> {
  value: string;
}

export const AccordionItem = React.forwardRef<HTMLDivElement, AccordionItemProps>(
  ({ value, className, children, ...props }, ref) => {
    const ctx = React.useContext(AccordionContext);
    const isOpen = Boolean(ctx?.openValues.includes(value));

    return (
      <ItemContext.Provider value={{ value, isOpen }}>
        <div
          ref={ref}
          data-state={isOpen ? "open" : "closed"}
          className={cn("border-b border-[#F1F5F9] last:border-b-0", className)}
          {...props}
        >
          {children}
        </div>
      </ItemContext.Provider>
    );
  }
);
AccordionItem.displayName = "AccordionItem";

export const AccordionTrigger = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement>
>(({ className, children, onClick, ...props }, ref) => {
  const acc = React.useContext(AccordionContext);
  const item = React.useContext(ItemContext);
  const isOpen = Boolean(item?.isOpen);

  return (
    <button
      ref={ref}
      type="button"
      aria-expanded={isOpen}
      data-state={isOpen ? "open" : "closed"}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented && item && acc) acc.toggle(item.value);
      }}
      className={cn(
        "flex w-full cursor-pointer items-center justify-between gap-2 rounded-[6px] py-2 text-left text-[13px] font-medium text-[#475569] transition-colors duration-150 hover:text-[#142B49] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]",
        className
      )}
      {...props}
    >
      <span className="min-w-0 flex-1">{children}</span>
      <ChevronDown
        className={cn(
          "h-4 w-4 shrink-0 text-[#64748B] transition-transform duration-150 motion-reduce:transition-none",
          isOpen && "rotate-180"
        )}
        aria-hidden="true"
      />
    </button>
  );
});
AccordionTrigger.displayName = "AccordionTrigger";

export const AccordionContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, children, ...props }, ref) => {
  const item = React.useContext(ItemContext);
  const isOpen = Boolean(item?.isOpen);

  return (
    <div
      ref={ref}
      aria-hidden={!isOpen}
      data-state={isOpen ? "open" : "closed"}
      className={cn(
        "grid transition-[grid-template-rows,opacity] duration-150 ease-out motion-reduce:transition-none",
        isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      )}
      {...props}
    >
      <div className="overflow-hidden">
        <div className={cn("pb-2 pt-1.5", className)}>{children}</div>
      </div>
    </div>
  );
});
AccordionContent.displayName = "AccordionContent";
