import * as React from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
  invalid?: boolean;
  describedBy?: string;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      type,
      error,
      invalid,
      describedBy,
      "aria-invalid": ariaInvalidProp,
      "aria-describedby": ariaDescribedbyProp,
      ...props
    },
    ref
  ) => {
    const isInvalid = Boolean(invalid ?? error);
    const computedAriaInvalid = ariaInvalidProp ?? (isInvalid ? true : undefined);
    const computedAriaDescribedby = ariaDescribedbyProp ?? describedBy;

    const baseClasses = cn(
      "flex h-9 w-full rounded-[6px] border border-[#E5E7EB] bg-white py-1.5 text-[13px] font-normal text-[#141413] max-sm:min-h-11 max-sm:text-base ring-offset-background file:border-0 file:bg-transparent file:text-[12.5px] file:font-medium placeholder:text-[#64748B] focus-visible:outline-none focus-visible:border-primary-500 focus-visible:ring-2 focus-visible:ring-primary-500/15 disabled:cursor-not-allowed disabled:opacity-50 transition-colors",
      type === "search" ? "pl-9 pr-3.5" : "px-3",
      isInvalid && "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20",
      className
    );

    if (type === "search") {
      return (
        <div className="relative flex w-full items-center">
          <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#64748B]" aria-hidden="true" />
          <input
            type={type}
            aria-invalid={computedAriaInvalid}
            aria-describedby={computedAriaDescribedby}
            className={baseClasses}
            ref={ref}
            {...props}
          />
        </div>
      );
    }

    return (
      <input
        type={type}
        aria-invalid={computedAriaInvalid}
        aria-describedby={computedAriaDescribedby}
        className={baseClasses}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export { Input };
