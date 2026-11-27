"use client";

import React, {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  useCallback,
  forwardRef,
} from "react";
import { ChevronDown, Check } from "lucide-react";
import { cn } from "@/lib/utils";

interface SelectContextType {
  value: string;
  onValueChange: (val: string) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  disabled?: boolean;
  registerItem: (val: string, label: React.ReactNode) => void;
  getItemLabel: (val: string) => React.ReactNode;
}

const SelectContext = createContext<SelectContextType | null>(null);

export interface SelectProps {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  children: React.ReactNode;
}

export function Select({
  value: controlledValue,
  defaultValue = "",
  onValueChange,
  disabled = false,
  children,
}: SelectProps) {
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Label registry mapping values to their human-readable labels
  const itemLabelsRef = useRef<Map<string, React.ReactNode>>(new Map());
  const [, setItemLabelsVersion] = useState(0);

  const registerItem = useCallback((val: string, label: React.ReactNode) => {
    if (itemLabelsRef.current.get(val) !== label) {
      itemLabelsRef.current.set(val, label);
      setItemLabelsVersion((v) => v + 1);
    }
  }, []);

  const getItemLabel = useCallback((val: string) => {
    return itemLabelsRef.current.get(val);
  }, []);

  const isControlled = controlledValue !== undefined;
  const value = isControlled ? controlledValue : uncontrolledValue;

  const handleValueChange = (newVal: string) => {
    if (!isControlled) {
      setUncontrolledValue(newVal);
    }
    onValueChange?.(newVal);
    setOpen(false);
  };

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  return (
    <SelectContext.Provider
      value={{
        value,
        onValueChange: handleValueChange,
        open,
        setOpen,
        disabled,
        registerItem,
        getItemLabel,
      }}
    >
      <div ref={containerRef} className="relative inline-block w-full text-left">
        {children}
      </div>
    </SelectContext.Provider>
  );
}

export interface SelectTriggerProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  className?: string;
  children?: React.ReactNode;
  invalid?: boolean;
  error?: boolean;
  describedBy?: string;
}

export const SelectTrigger = forwardRef<HTMLButtonElement, SelectTriggerProps>(
  (
    {
      className,
      children,
      invalid,
      error,
      describedBy,
      "aria-invalid": ariaInvalidProp,
      "aria-describedby": ariaDescribedbyProp,
      ...props
    },
    ref
  ) => {
    const ctx = useContext(SelectContext);
    if (!ctx) throw new Error("SelectTrigger must be used inside Select");

    const isInvalid = Boolean(invalid ?? error);
    const computedAriaDescribedby = ariaDescribedbyProp ?? describedBy;

    return (
      <button
        ref={ref}
        type="button"
        aria-expanded={ctx.open}
        disabled={ctx.disabled}
        onClick={() => ctx.setOpen(!ctx.open)}
        aria-describedby={computedAriaDescribedby}
        data-invalid={isInvalid ? "true" : undefined}
        className={cn(
          "flex h-control w-full items-center justify-between rounded-lg border border-input bg-card px-3 py-1.5 text-control text-foreground shadow-xs placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1 transition-all",
          isInvalid && "border-destructive focus:ring-destructive",
          className
        )}
        {...props}
      >
        {children}
        <ChevronDown
          className={cn(
            "h-4 w-4 text-[#8C7A70] opacity-75 transition-transform duration-200 shrink-0 ml-1.5",
            ctx.open && "rotate-180"
          )}
        />
      </button>
    );
  }
);
SelectTrigger.displayName = "SelectTrigger";

export interface SelectValueProps {
  placeholder?: string;
  className?: string;
  children?: React.ReactNode;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function SelectValue({
  placeholder = "Select...",
  className,
  children,
}: SelectValueProps) {
  const ctx = useContext(SelectContext);
  if (!ctx) throw new Error("SelectValue must be used inside Select");

  // 1. Explicit children provided to SelectValue takes top priority
  if (children !== undefined && children !== null && children !== "") {
    return (
      <span className={cn("truncate text-left flex-1", className)}>
        {children}
      </span>
    );
  }

  // 2. Lookup registered label from SelectItem components
  const registeredLabel = ctx.value ? ctx.getItemLabel(ctx.value) : undefined;
  if (registeredLabel !== undefined && registeredLabel !== null) {
    return (
      <span className={cn("truncate text-left flex-1", className)}>
        {registeredLabel}
      </span>
    );
  }

  // 3. Strict UUID safety guard: If value is a raw UUID, NEVER render it
  const isRawUuid = Boolean(ctx.value && UUID_REGEX.test(ctx.value));
  if (isRawUuid) {
    return (
      <span className={cn("truncate text-left flex-1 text-[#8C7A70]", className)}>
        {placeholder}
      </span>
    );
  }

  // 4. "all" or empty value fallback to placeholder
  if (!ctx.value || ctx.value === "all") {
    return (
      <span className={cn("truncate text-left flex-1", className)}>
        {placeholder}
      </span>
    );
  }

  return (
    <span className={cn("truncate text-left flex-1", className)}>
      {ctx.value}
    </span>
  );
}

export interface SelectContentProps {
  className?: string;
  children: React.ReactNode;
}

export function SelectContent({ className, children }: SelectContentProps) {
  const ctx = useContext(SelectContext);
  if (!ctx) throw new Error("SelectContent must be used inside Select");

  if (!ctx.open) return null;

  return (
    <div
      className={cn(
        "absolute left-0 top-full z-50 mt-1 max-h-[280px] w-full min-w-[8rem] overflow-y-auto rounded-2xl border border-[#F0EAE6] bg-white p-1 text-[#233047] shadow-xl shadow-black/[0.08] transition-all",
        className
      )}
    >
      <div className="py-1">{children}</div>
    </div>
  );
}

export interface SelectItemProps {
  value: string;
  children: React.ReactNode;
  className?: string;
}

export function SelectItem({ value, children, className }: SelectItemProps) {
  const ctx = useContext(SelectContext);
  if (!ctx) throw new Error("SelectItem must be used inside Select");

  useEffect(() => {
    ctx.registerItem(value, children);
  }, [value, children, ctx]);

  const isSelected = ctx.value === value;

  return (
    <div
      onClick={() => ctx.onValueChange(value)}
      className={cn(
        "relative flex cursor-pointer select-none items-center justify-between rounded-xl px-3 py-2 text-xs font-medium outline-none transition-colors hover:bg-[#FBECE7] hover:text-[#DE896A]",
        isSelected && "bg-[#FBECE7] font-semibold text-[#DE896A]",
        className
      )}
    >
      <span className="truncate">{children}</span>
      {isSelected && <Check className="h-3.5 w-3.5 text-[#DE896A] shrink-0 ml-2" />}
    </div>
  );
}
