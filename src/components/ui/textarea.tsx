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
          "flex min-h-[72px] w-full resize-y rounded-xl border border-[#F1E4DC] bg-white px-3.5 py-2 text-control text-[#1E293B] placeholder:text-[#64748B] focus-visible:outline-none focus-visible:border-[#EA580C] focus-visible:ring-2 focus-visible:ring-[#EA580C]/15 disabled:cursor-not-allowed disabled:opacity-50 transition-colors",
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
