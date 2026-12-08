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
import { createPortal } from "react-dom";
import { ChevronDown, Check } from "lucide-react";
import { cn } from "@/lib/utils";

interface SelectContextType {
  value: string;
  onValueChange: (val: string) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  disabled?: boolean;
  listboxId: string;
  activeIndex: number;
  setActiveIndex: React.Dispatch<React.SetStateAction<number>>;
  triggerRef: React.MutableRefObject<HTMLButtonElement | null>;
  menuRef: React.RefObject<HTMLDivElement>;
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
  const [activeIndex, setActiveIndex] = useState(-1);
  const listboxId = React.useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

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

  const handleValueChange = useCallback((newVal: string) => {
    if (!isControlled) {
      setUncontrolledValue(newVal);
    }
    onValueChange?.(newVal);
    setOpen(false);
    setActiveIndex(-1);
    triggerRef.current?.focus();
  }, [isControlled, onValueChange]);

  // Close on outside mousedown/pointerdown or Escape key (capture phase so Escape doesn't close parent Dialog)
  useEffect(() => {
    if (!open) {
      setActiveIndex(-1);
      return;
    }
    const handlePointerOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", handlePointerOutside, true);
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", handlePointerOutside, true);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open]);

  const contextValue = React.useMemo<SelectContextType>(() => ({
    value,
    onValueChange: handleValueChange,
    open,
    setOpen,
    disabled,
    listboxId,
    activeIndex,
    setActiveIndex,
    triggerRef,
    menuRef,
    registerItem,
    getItemLabel,
  }), [value, handleValueChange, open, disabled, listboxId, activeIndex, registerItem, getItemLabel]);

  return (
    <SelectContext.Provider value={contextValue}>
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
      onKeyDown,
      ...props
    },
    ref
  ) => {
    const ctx = useContext(SelectContext);
    if (!ctx) throw new Error("SelectTrigger must be used inside Select");

    const isInvalid = Boolean(invalid ?? error);
    const computedAriaDescribedby = ariaDescribedbyProp ?? describedBy;
    const computedAriaInvalid = ariaInvalidProp ?? (isInvalid ? true : undefined);

    const setRefs = (node: HTMLButtonElement | null) => {
      ctx.triggerRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    };

    const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
      onKeyDown?.(e);
      if (ctx.disabled) return;

      if (!ctx.open) {
        if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          ctx.setOpen(true);
        }
        return;
      }

      const menu = ctx.menuRef.current;
      const items = menu ? Array.from(menu.querySelectorAll<HTMLElement>('[role="option"]:not([aria-disabled="true"])')) : [];
      if (e.key === "Tab") {
        ctx.setOpen(false);
        return;
      }
      if (!items.length) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        const next = ctx.activeIndex < 0 ? 0 : (ctx.activeIndex + 1) % items.length;
        ctx.setActiveIndex(next);
        items[next]?.scrollIntoView({ block: "nearest" });
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        const prev = ctx.activeIndex < 0 ? items.length - 1 : (ctx.activeIndex - 1 + items.length) % items.length;
        ctx.setActiveIndex(prev);
        items[prev]?.scrollIntoView({ block: "nearest" });
      } else if (e.key === "Home") {
        e.preventDefault();
        ctx.setActiveIndex(0);
        items[0]?.scrollIntoView({ block: "nearest" });
      } else if (e.key === "End") {
        e.preventDefault();
        const last = items.length - 1;
        ctx.setActiveIndex(last);
        items[last]?.scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        const target = items[ctx.activeIndex >= 0 ? ctx.activeIndex : 0];
        const nextVal = target?.getAttribute("data-value");
        if (nextVal !== null && nextVal !== undefined) {
          ctx.onValueChange(nextVal);
        }
      }
    };

    const activeOptionId = ctx.open && ctx.activeIndex >= 0 ? `${ctx.listboxId}-opt-${ctx.activeIndex}` : undefined;

    return (
      <button
        ref={setRefs}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={ctx.open}
        aria-controls={ctx.listboxId}
        aria-activedescendant={activeOptionId}
        aria-invalid={computedAriaInvalid}
        disabled={ctx.disabled}
        onClick={(e) => {
          e.stopPropagation();
          ctx.setOpen(!ctx.open);
        }}
        onKeyDown={handleTriggerKeyDown}
        aria-describedby={computedAriaDescribedby}
        data-invalid={isInvalid ? "true" : undefined}
        className={cn(
          "flex h-9 w-full min-w-0 items-center justify-between rounded-[6px] border border-[#E5E7EB] bg-white px-3 py-1.5 text-[13px] font-normal text-[#142B49] max-sm:min-h-11 max-sm:text-base transition-colors hover:border-[#CBD5E1] focus-visible:outline-none focus-visible:border-[#DE896A] focus-visible:ring-2 focus-visible:ring-[#DE896A]/15 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer",
          ctx.open && "border-[#DE896A] ring-2 ring-[#DE896A]/15",
          isInvalid && "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20",
          className
        )}
        {...props}
      >
        {children}
        <ChevronDown
          className={cn(
            "h-4 w-4 text-[#64748B] transition-transform duration-150 shrink-0 ml-2",
            ctx.open && "rotate-180"
          )}
          aria-hidden="true"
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

  if (children !== undefined && children !== null && children !== "") {
    return (
      <span className={cn("min-w-0 flex-1 truncate text-left", className)}>
        {children}
      </span>
    );
  }

  const registeredLabel = ctx.value ? ctx.getItemLabel(ctx.value) : undefined;
  if (registeredLabel !== undefined && registeredLabel !== null) {
    return (
      <span className={cn("min-w-0 flex-1 truncate text-left", className)}>
        {registeredLabel}
      </span>
    );
  }

  const isRawUuid = Boolean(ctx.value && UUID_REGEX.test(ctx.value));
  if (isRawUuid) {
    return (
      <span className={cn("min-w-0 flex-1 truncate text-left text-[#64748B]", className)}>
        {placeholder}
      </span>
    );
  }

  if (!ctx.value || ctx.value === "all") {
    return (
      <span className={cn("min-w-0 flex-1 truncate text-left text-[#64748B]", className)}>
        {placeholder}
      </span>
    );
  }

  return (
    <span className={cn("min-w-0 flex-1 truncate text-left", className)}>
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
  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    left?: number;
    right?: number;
    minWidth: number;
    maxWidth: number;
    maxHeight: number;
  } | null>(null);

  const { open, setOpen, triggerRef, menuRef, listboxId, activeIndex, setActiveIndex } = ctx;
  const hasCoords = Boolean(coords);

  useEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }

    const updatePosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      if (rect.bottom < 0 || rect.top > viewportHeight) {
        setOpen(false);
        return;
      }

      const EDGE_PADDING = 12;
      const MAX_MENU_WIDTH = 360;

      const spaceBelow = viewportHeight - rect.bottom - EDGE_PADDING;
      const spaceAbove = rect.top - EDGE_PADDING;
      const openUpward = spaceBelow < 220 && spaceAbove > spaceBelow;
      const availableHeight = Math.max(120, openUpward ? spaceAbove : spaceBelow);
      const maxHeight = Math.min(280, availableHeight);

      const availableWidth = Math.max(160, viewportWidth - EDGE_PADDING * 2);
      const minWidth = Math.min(rect.width, availableWidth);
      const desiredMaxWidth = Math.min(Math.max(rect.width, MAX_MENU_WIDTH), availableWidth);

      const spaceRightFromTriggerLeft = viewportWidth - rect.left - EDGE_PADDING;
      const spaceLeftFromTriggerRight = rect.right - EDGE_PADDING;

      let left: number | undefined;
      let right: number | undefined;
      let maxWidth: number;

      if (rect.left >= EDGE_PADDING && spaceRightFromTriggerLeft >= desiredMaxWidth) {
        left = rect.left;
        maxWidth = desiredMaxWidth;
      } else if (
        rect.right <= viewportWidth - EDGE_PADDING &&
        spaceLeftFromTriggerRight > spaceRightFromTriggerLeft &&
        spaceLeftFromTriggerRight >= minWidth
      ) {
        right = Math.max(EDGE_PADDING, viewportWidth - rect.right);
        maxWidth = Math.min(desiredMaxWidth, spaceLeftFromTriggerRight);
      } else {
        left = Math.max(EDGE_PADDING, Math.min(rect.left, viewportWidth - minWidth - EDGE_PADDING));
        maxWidth = Math.min(
          desiredMaxWidth,
          Math.max(minWidth, viewportWidth - left - EDGE_PADDING)
        );
      }

      setCoords({
        ...(openUpward
          ? { bottom: viewportHeight - rect.top + 6 }
          : { top: rect.bottom + 6 }),
        left,
        right,
        minWidth,
        maxWidth,
        maxHeight,
      });
    };

    updatePosition();

    const handleScroll = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      updatePosition();
    };

    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [open, setOpen, triggerRef, menuRef]);

  // Initialize active highlight & assign option IDs when menu opens, without moving DOM focus out of Dialog
  useEffect(() => {
    if (!open || !hasCoords) return;
    const raf = requestAnimationFrame(() => {
      const menu = menuRef.current;
      if (!menu) return;
      const items = Array.from(menu.querySelectorAll<HTMLElement>('[role="option"]:not([aria-disabled="true"])'));
      let selectedIdx = -1;
      items.forEach((el, idx) => {
        el.id = `${listboxId}-opt-${idx}`;
        el.setAttribute("data-highlighted", "false");
        if (el.getAttribute("aria-selected") === "true") selectedIdx = idx;
      });
      const initial = selectedIdx >= 0 ? selectedIdx : 0;
      setActiveIndex(initial);
      items[initial]?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(raf);
  }, [open, hasCoords, menuRef, listboxId, setActiveIndex]);

  useEffect(() => {
    const menu = menuRef.current;
    if (!menu || !open) return;
    const items = Array.from(menu.querySelectorAll<HTMLElement>('[role="option"]:not([aria-disabled="true"])'));
    items.forEach((el, idx) => {
      el.setAttribute("data-highlighted", idx === activeIndex ? "true" : "false");
    });
  }, [open, activeIndex, menuRef]);

  if (!open || typeof document === "undefined" || !coords) return null;

  return createPortal(
    <div
      ref={menuRef}
      id={ctx.listboxId}
      role="listbox"
      data-select-portal="true"
      onMouseDown={(e) => {
        // Keep focus on SelectTrigger inside modal FocusScope so mouse selection works cleanly
        e.preventDefault();
        e.stopPropagation();
      }}
      style={{
        position: "fixed",
        top: coords.top,
        bottom: coords.bottom,
        left: coords.left,
        right: coords.right,
        minWidth: coords.minWidth,
        maxWidth: coords.maxWidth,
        maxHeight: coords.maxHeight,
        zIndex: 100,
        pointerEvents: "auto",
        ["--radix-select-content-available-width" as string]: `${coords.maxWidth}px`,
        ["--radix-select-content-available-height" as string]: `${coords.maxHeight}px`,
      }}
      className={cn(
        "form-menu overflow-y-auto overflow-x-hidden rounded-[6px] border border-[#E5E7EB] bg-white p-1 text-[#102747] shadow-md shadow-black/[0.06] [scrollbar-width:thin] [scrollbar-color:#CBD5E1_transparent]",
        className
      )}
    >
      <div className="space-y-0.5">{children}</div>
    </div>,
    document.body
  );
}

export interface SelectItemProps {
  value: string;
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
}

export function SelectItem({ value, children, className, disabled = false }: SelectItemProps) {
  const ctx = useContext(SelectContext);
  if (!ctx) throw new Error("SelectItem must be used inside Select");
  const { registerItem, value: selectedValue, onValueChange } = ctx;

  useEffect(() => {
    registerItem(value, children);
  }, [value, children, registerItem]);

  const isSelected = selectedValue === value;

  return (
    <div
      role="option"
      data-value={value}
      aria-selected={isSelected}
      aria-disabled={disabled || undefined}
      onMouseDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) onValueChange(value);
      }}
      className={cn(
        "relative flex cursor-pointer select-none items-center justify-between gap-2 rounded-[4px] px-2.5 py-1.5 text-[13px] font-normal text-[#102747] outline-none transition-colors hover:bg-[#F8FAFC] data-[highlighted=true]:bg-[#F8FAFC]",
        isSelected && "bg-[#FDF3F0] font-medium text-[#102747]",
        disabled && "pointer-events-none cursor-not-allowed opacity-50",
        className
      )}
    >
      <span className="min-w-0 flex-1 break-words leading-[18px]">{children}</span>
      {isSelected && <Check className="h-4 w-4 shrink-0 text-[#DE896A]" aria-hidden="true" />}
    </div>
  );
}

export interface DropdownOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
  group?: string;
  /** Optional coloured dot (a `bg-*` class) shown before the label, in the list and in the closed trigger. */
  dot?: string;
}

export interface DropdownSelectProps {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: DropdownOption[];
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
  contentClassName?: string;
  "aria-label"?: string;
}

/** Unified dropdown control matching the TeqCertify LMS Select design across all pages and modals. */
export function DropdownSelect({
  id,
  value,
  onValueChange,
  options,
  placeholder = "Select...",
  disabled = false,
  invalid = false,
  describedBy,
  className,
  contentClassName,
  "aria-label": ariaLabel,
}: DropdownSelectProps) {
  const selected = options.find((opt) => opt.value === value);
  const displayLabel = selected
    ? selected.dot
      ? (
          <span className="inline-flex min-w-0 items-center gap-2">
            <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 rounded-full", selected.dot)} />
            <span className="truncate">{selected.label}</span>
          </span>
        )
      : selected.label
    : undefined;

  return (
    <Select value={value} onValueChange={onValueChange} disabled={disabled}>
      <SelectTrigger
        id={id}
        invalid={invalid}
        describedBy={describedBy}
        aria-label={ariaLabel}
        className={className}
      >
        <SelectValue placeholder={placeholder}>{displayLabel}</SelectValue>
      </SelectTrigger>
      <SelectContent className={contentClassName}>
        {options.map((opt, idx) => {
          const prevGroup = idx > 0 ? options[idx - 1].group : undefined;
          const showGroup = Boolean(opt.group) && opt.group !== prevGroup;
          return (
            <React.Fragment key={opt.value}>
              {showGroup && (
                <div
                  role="presentation"
                  className={cn(
                    "px-2.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-[#64748B]",
                    idx > 0 && "mt-1 border-t border-[#F1F5F9]"
                  )}
                >
                  {opt.group}
                </div>
              )}
              <SelectItem value={opt.value} disabled={opt.disabled}>
                {opt.description ? (
                  <span className="block min-w-0">
                    <span className="block break-words text-[13px] font-medium leading-[18px] text-[#142B49]">
                      {opt.label}
                    </span>
                    <span className="mt-0.5 block break-words text-[11.5px] font-normal leading-4 text-[#64748B] tabular-nums">
                      {opt.description}
                    </span>
                  </span>
                ) : opt.dot ? (
                  <span className="inline-flex min-w-0 items-center gap-2">
                    <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 rounded-full", opt.dot)} />
                    {opt.label}
                  </span>
                ) : (
                  opt.label
                )}
              </SelectItem>
            </React.Fragment>
          );
        })}
      </SelectContent>
    </Select>
  );
}
