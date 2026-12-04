import { Badge, type BadgeTone } from "@/components/ui/Badge";

const TONES: Record<string, BadgeTone> = {
  ACTIVE: "green", PUBLISHED: "green", OPEN: "green", PRESENT: "green", APPROVED: "green", ISSUED: "green", COMPLETED: "green", EVALUATED: "green", VERIFIED: "green",
  DRAFT: "amber", PENDING: "amber", PENDING_ACTIVATION: "amber", PLANNED: "amber", LATE: "amber",
  SUBMITTED: "blue", EXCUSED: "blue", IN_PROGRESS: "blue",
  CLOSED: "neutral", ARCHIVED: "neutral", INACTIVE: "neutral", NOTED: "neutral", ENDED: "neutral",
  ABSENT: "red", REJECTED: "red", CANCELLED: "red", DROPPED: "red", REVOKED: "red", FLAGGED: "red", SUSPENDED: "red",
};

/** A trainee who has not set a password yet gets its own amber tint (used wherever the status appears). */
const STATUS_CLASS: Record<string, string> = {
  PENDING_ACTIVATION: "border-[#FDE3B5] bg-[#FFF7E6] text-[#B45309]",
};

const DOT_TONES: Record<BadgeTone, string> = {
  green: "bg-emerald-600",
  amber: "bg-amber-600",
  blue: "bg-sky-600",
  neutral: "bg-[#64748B]",
  red: "bg-red-600",
  orange: "bg-[#DE896A]",
  purple: "bg-purple-600",
};

export const humanize = (value: string): string =>
  value.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

/** Status chip with a consistent colour per state; never shows the raw enum casing. */
export function StatusBadge({
  status,
  className,
  showDot = false,
  label,
}: {
  status?: unknown;
  className?: string;
  showDot?: boolean;
  /** Shorter text to show instead of the humanised status (the full status stays in the title). */
  label?: string;
}) {
  if (status == null || status === "") return <span className="text-muted-foreground">—</span>;
  const key = String(status).toUpperCase();
  const tone = TONES[key] ?? "neutral";
  return (
    <Badge
      tone={tone}
      title={label ? humanize(key) : undefined}
      className={`inline-flex h-[22px] w-fit shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] px-2 text-[12px] font-medium leading-4 ${STATUS_CLASS[key] ?? ""} ${className ?? ""}`}
    >
      {showDot && (
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT_TONES[tone]}`}
          aria-hidden="true"
        />
      )}
      {label ?? humanize(key)}
    </Badge>
  );
}
