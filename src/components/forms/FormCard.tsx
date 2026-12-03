import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Card used by every section of the Trainer create / edit forms: 8px radius, white surface with a neutral border,
 * a 16px semibold heading in its own divided header band and a 20px body.
 */
export function FormCard({
  id,
  title,
  description,
  children,
  className,
  compact = false,
}: {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
  /** Tighter header band and body padding (16px) for dense forms. */
  compact?: boolean;
}) {
  return (
    <section aria-labelledby={id} className={cn("form-enter min-w-0 rounded-[8px] border border-[#E5E7EB] bg-white", className)}>
      <div className={cn("border-b border-[#F1F5F9]", compact ? "px-4 py-2.5" : "px-5 py-3.5")}>
        <h2 id={id} className="text-[16px] font-semibold leading-6 text-[#0F172A]">
          {title}
        </h2>
        {description && <p className="mt-0.5 text-[12.5px] leading-[18px] text-[#64748B]">{description}</p>}
      </div>
      <div className={cn("space-y-4", compact ? "p-4" : "p-5")}>{children}</div>
    </section>
  );
}
