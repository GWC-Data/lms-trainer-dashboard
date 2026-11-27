import * as React from "react";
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

    return (
      <input
        type={type}
        aria-invalid={computedAriaInvalid}
        aria-describedby={computedAriaDescribedby}
        className={cn(
          "flex h-control w-full rounded-lg border border-input bg-card px-3 py-1.5 text-control text-foreground ring-offset-background file:border-0 file:bg-transparent file:text-control file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 transition-colors",
          isInvalid && "border-destructive focus-visible:ring-destructive",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export { Input };
