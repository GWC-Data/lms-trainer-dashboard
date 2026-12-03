import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";

/**
 * Label + control + message block shared by the Trainer create / edit forms: 13px medium label, 6px gap to the
 * control, required / optional markers and a single validation message.
 */
export function FormField({
  id,
  label,
  required,
  optional,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  optional?: boolean;
  hint?: string;
  error?: string;
  children: (props: { id: string; describedBy?: string; invalid: boolean }) => ReactNode;
}) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id} className="flex items-center gap-1.5 text-[13px] font-medium leading-[18px] text-[#142B49]">
        <span>
          {label}
          {required && <span className="ml-0.5 text-[#DE896A]">*</span>}
        </span>
        {optional && <span className="text-[11.5px] font-normal text-[#64748B]">(optional)</span>}
      </Label>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {error ? (
        <p id={`${id}-error`} role="alert" className="form-reveal text-[12px] font-medium leading-4 text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[12px] leading-4 text-[#64748B]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
