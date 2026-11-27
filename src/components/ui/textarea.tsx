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
          "flex min-h-[72px] w-full resize-y rounded-lg border border-input bg-card px-3 py-1.5 text-control text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
          isInvalid && "border-destructive focus-visible:ring-destructive",
          className
        )}
        {...props}
      />
    );
  }
);
Textarea.displayName = "Textarea";

export { Textarea };
