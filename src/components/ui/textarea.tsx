import * as React from "react";
import { cn } from "@/lib/utils";

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: boolean;
  invalid?: boolean;
  describedBy?: string;
}

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      className,
      error,
      invalid,
      describedBy,
      "aria-invalid": ariaInvalidProp,
      "aria-describedby": ariaDescribedbyProp,
      rows = 3,
      ...props
    },
    ref
  ) => {
    const isInvalid = Boolean(invalid ?? error);
    const computedAriaInvalid = ariaInvalidProp ?? (isInvalid ? true : undefined);
    const computedAriaDescribedby = ariaDescribedbyProp ?? describedBy;

    return (
      <textarea
        ref={ref}
        rows={rows}
        aria-invalid={computedAriaInvalid}
        aria-describedby={computedAriaDescribedby}
        className={cn(
          "flex min-h-[72px] w-full resize-y rounded-[6px] border border-[#E5E7EB] bg-white px-3 py-2 text-[14px] font-normal text-[#141413] max-sm:text-base placeholder:text-[#64748B] focus-visible:outline-none focus-visible:border-primary-500 focus-visible:ring-2 focus-visible:ring-primary-500/15 disabled:cursor-not-allowed disabled:opacity-50 transition-colors",
          isInvalid && "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20",
          className
        )}
        {...props}
      />
    );
  }
);
Textarea.displayName = "Textarea";

export { Textarea };
