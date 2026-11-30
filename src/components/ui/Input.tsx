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
      "flex h-control w-full border border-[#F3E3D9] bg-white py-1.5 text-control text-[#102747] ring-offset-background file:border-0 file:bg-transparent file:text-control file:font-medium placeholder:text-[#64748B] focus-visible:outline-none focus-visible:border-[#FF6500] focus-visible:ring-2 focus-visible:ring-[#FF6500]/15 disabled:cursor-not-allowed disabled:opacity-50 transition-colors",
      type === "search" ? "rounded-full pl-9 pr-4 shadow-[0_1px_4px_rgba(0,0,0,0.03)]" : "rounded-xl px-3.5",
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
