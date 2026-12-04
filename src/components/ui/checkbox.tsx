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

export interface CheckboxIndicatorProps {
  checked?: boolean;
  indeterminate?: boolean;
  disabled?: boolean;
  className?: string;
}

const checkboxState = (checked: boolean, indeterminate: boolean): "checked" | "indeterminate" | "unchecked" =>
  checked ? "checked" : indeterminate ? "indeterminate" : "unchecked";

const checkboxVisualClass = (checked: boolean, indeterminate: boolean) =>
  cn(
    "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border transition-[background-color,border-color] duration-150 motion-reduce:transition-none",
    checked || indeterminate
      ? "border-[#DE896A] bg-[#DE896A] text-white"
      : "border-[#CBD5E1] bg-white text-transparent"
  );

const checkboxIcon = (checked: boolean, indeterminate: boolean) =>
  checked ? (
    <Check className="form-pop h-3 w-3 stroke-[2.75]" aria-hidden="true" />
  ) : indeterminate ? (
    <Minus className="form-pop h-3 w-3 stroke-[2.75]" aria-hidden="true" />
  ) : null;

/** Presentational checkbox visual for use inside an already-interactive parent such as CommandItem. */
export function CheckboxIndicator({
  checked = false,
  indeterminate = false,
  disabled,
  className,
}: CheckboxIndicatorProps) {
  return (
    <span
      aria-hidden="true"
      data-state={checkboxState(checked, indeterminate)}
      data-disabled={disabled ? "" : undefined}
      className={cn(checkboxVisualClass(checked, indeterminate), disabled && "opacity-50", className)}
    >
      {checkboxIcon(checked, indeterminate)}
    </span>
  );
}

/** Accessible Shadcn-style Checkbox using Check / Minus Lucide icons and brand #DE896A active styling. */
export const Checkbox = React.forwardRef<HTMLButtonElement, CheckboxProps>(
  ({ checked = false, indeterminate = false, onCheckedChange, disabled, className, onClick, ...props }, ref) => {
    const state = checkboxState(checked, indeterminate);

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
          "peer cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50",
          checkboxVisualClass(checked, indeterminate),
          !checked && !indeterminate && "hover:border-[#94A3B8]",
          className
        )}
        {...props}
      >
        {checkboxIcon(checked, indeterminate)}
      </button>
    );
  }
);
Checkbox.displayName = "Checkbox";
