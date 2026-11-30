import { Badge, type BadgeTone } from "@/components/ui/Badge";

const TONES: Record<string, BadgeTone> = {
  ACTIVE: "green", PUBLISHED: "green", OPEN: "green", PRESENT: "green", APPROVED: "green", ISSUED: "green", COMPLETED: "green", EVALUATED: "green", VERIFIED: "green",
  DRAFT: "amber", PENDING: "amber", PLANNED: "amber", LATE: "amber",
  SUBMITTED: "blue", EXCUSED: "blue", IN_PROGRESS: "blue",
  CLOSED: "neutral", ARCHIVED: "neutral", INACTIVE: "neutral", NOTED: "neutral",
  ABSENT: "red", REJECTED: "red", CANCELLED: "red", DROPPED: "red", REVOKED: "red", FLAGGED: "red",
};

export const humanize = (value: string): string =>
  value.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

/** Status chip with a consistent colour per state; never shows the raw enum casing. */
export function StatusBadge({ status, className }: { status?: unknown; className?: string }) {
  if (status == null || status === "") return <span className="text-muted-foreground">—</span>;
  const key = String(status).toUpperCase();
  return <Badge tone={TONES[key] ?? "neutral"} className={className}>{humanize(key)}</Badge>;
}
