"use client";

import * as React from "react";
import { Check, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

export interface CheckboxProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onChange" | "checked"> {
  checked?: boolean;
  indeterminate?: boolean;
  onCheckedChange?: (checked: boolean) => void;
}

/** Accessible Shadcn-style Checkbox using Check / Minus Lucide icons and brand #DE896A active styling. */
export const Checkbox = React.forwardRef<HTMLButtonElement, CheckboxProps>(
  ({ checked = false, indeterminate = false, onCheckedChange, disabled, className, onClick, ...props }, ref) => {
    const state: "checked" | "indeterminate" | "unchecked" = checked
      ? "checked"
      : indeterminate
        ? "indeterminate"
        : "unchecked";

    return (
      <button
        ref={ref}
        type="button"
        role="checkbox"
        aria-checked={indeterminate && !checked ? "mixed" : checked}
        data-state={state}
        disabled={disabled}
        onClick={(e) => {
          onClick?.(e);
          if (!disabled && !e.defaultPrevented) {
            onCheckedChange?.(!checked);
          }
        }}
        className={cn(
          "peer inline-flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-[4px] border transition-[background-color,border-color] duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50",
          checked || indeterminate
            ? "border-[#DE896A] bg-[#DE896A] text-white"
            : "border-[#CBD5E1] bg-white text-transparent hover:border-[#94A3B8]",
          className
        )}
        {...props}
      >
        {checked ? (
          <Check className="form-pop h-3 w-3 stroke-[2.75]" aria-hidden="true" />
        ) : indeterminate ? (
          <Minus className="form-pop h-3 w-3 stroke-[2.75]" aria-hidden="true" />
        ) : null}
      </button>
    );
  }
);
Checkbox.displayName = "Checkbox";
