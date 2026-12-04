import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Header shared by the Trainer create / edit form pages: a compact back arrow beside the 24px title (with optional
 * status badge), supporting text, and a slot (filled through `actionsRef`) for the Cancel / Save buttons on the right.
 * `onBack` receives the click so the page can ask before leaving a dirty form.
 */
export function FormPageHeader({
  backHref,
  backLabel,
  title,
  subtitle,
  badge,
  onBack,
  actionsRef,
  actions,
  sticky = true,
  card = false,
  plain = false,
}: {
  backHref: string;
  backLabel: string;
  title: string;
  subtitle: string;
  badge?: ReactNode;
  onBack: () => void;
  actionsRef?: (node: HTMLDivElement | null) => void;
  /** Rendered directly in the actions slot (use instead of `actionsRef` when the buttons live in the page itself). */
  actions?: ReactNode;
  /** Pin the header to the top of the scroll area (default). Pages with their own pinned stepper pass false. */
  sticky?: boolean;
  /** Compact white card header: borderless back arrow, 20px title, no supporting text. */
  card?: boolean;
  /** Keeps the page background: borderless back arrow, 24px title and no supporting text. */
  plain?: boolean;
}) {
  return (
    <div
      className={
        card
          ? "rounded-[8px] border border-[#E5E7EB] bg-white px-4 py-3 max-sm:px-3"
          : sticky
          ? "sticky top-0 z-20 bg-[#FDF1EE] pb-2 shadow-[0_0_0_100vmax_#FDF1EE] [clip-path:inset(0_-100vmax_0_-100vmax)]"
          : undefined
      }
    >
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className={cn("flex min-w-0 items-center", plain || card ? "gap-2" : "gap-3")}>
          <Link
            href={backHref}
            aria-label={backLabel}
            title={backLabel}
            onClick={(event) => {
              event.preventDefault();
              onBack();
            }}
            className={cn(
              "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] text-[#64748B] transition-[color,border-color,background-color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] active:scale-[0.96] max-sm:h-11 max-sm:w-11 motion-reduce:transition-none motion-reduce:active:scale-100",
              card || plain
                ? "-ml-1.5 hover:bg-black/[0.04] hover:text-[#0F172A]"
                : "border border-[#E5E7EB] bg-white hover:border-[#DE896A]/60 hover:bg-white hover:text-[#8C4438]"
            )}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
          <div className="min-w-0">
            <h1 className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              <span className={cn("min-w-0 break-words font-semibold tracking-[-0.015em] text-[#0F172A]", card ? "text-[20px] leading-7" : "text-[24px] leading-8")}>
                {title}
              </span>
              {badge}
            </h1>
            {!card && !plain && <p className="text-[13px] leading-5 text-[#64748B]">{subtitle}</p>}
          </div>
        </div>
        <div ref={actionsRef} className="flex w-full shrink-0 flex-wrap items-center gap-2.5 sm:w-auto sm:flex-nowrap">
          {actions}
        </div>
      </header>
    </div>
  );
}
