"use client";

import * as React from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

/** Lightweight Shadcn-styled Command container for searchable Popover pickers. */
export const Command = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        "flex h-full w-full flex-col overflow-hidden rounded-[8px] bg-white text-[#142B49]",
        className
      )}
      {...props}
    />
  )
);
Command.displayName = "Command";

export interface CommandInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  wrapperClassName?: string;
}

export const CommandInput = React.forwardRef<HTMLInputElement, CommandInputProps>(
  ({ className, wrapperClassName, ...props }, ref) => (
    <div className={cn("flex items-center gap-2 border-b border-[#F1F5F9] px-3 py-2", wrapperClassName)}>
      <Search className="h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
      <input
        ref={ref}
        type="search"
        className={cn(
          "flex h-7 w-full bg-transparent text-[13px] text-[#142B49] placeholder:text-[#94A3B8] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        {...props}
      />
    </div>
  )
);
CommandInput.displayName = "CommandInput";

export const CommandList = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn("max-h-[240px] overflow-y-auto overflow-x-hidden p-1.5", className)}
      {...props}
    />
  )
);
CommandList.displayName = "CommandList";

export const CommandEmpty = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn("px-3 py-5 text-center text-[12.5px] text-[#64748B]", className)}
      {...props}
    />
  )
);
CommandEmpty.displayName = "CommandEmpty";

export interface CommandGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  heading?: React.ReactNode;
}

export const CommandGroup = React.forwardRef<HTMLDivElement, CommandGroupProps>(
  ({ className, heading, children, ...props }, ref) => (
    <div ref={ref} className={cn("space-y-0.5", className)} {...props}>
      {heading && (
        <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
          {heading}
        </div>
      )}
      {children}
    </div>
  )
);
CommandGroup.displayName = "CommandGroup";

export interface CommandItemProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onSelect"> {
  selected?: boolean;
  onSelect?: () => void;
}

export const CommandItem = React.forwardRef<HTMLButtonElement, CommandItemProps>(
  ({ className, selected, onSelect, onClick, children, ...props }, ref) => (
    <button
      ref={ref}
      type="button"
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) onSelect?.();
      }}
      className={cn(
        "flex w-full cursor-pointer items-start gap-2.5 rounded-[5px] px-2.5 py-2 text-left text-[13px] leading-snug text-[#142B49] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]",
        selected ? "bg-[#FDF8F6]" : "hover:bg-[#F8FAFC]",
        className
      )}
      {...props}
    >
      {children}
    </button>
  )
);
CommandItem.displayName = "CommandItem";
