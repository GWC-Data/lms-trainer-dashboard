import { formatDateParts } from "./format";

/** Date on the first line and the time muted on the second, so neither is ever cut off by the column width. */
export function DateTimeCell({ value }: { value: string | null | undefined }) {
  const parts = formatDateParts(value);
  if (!parts) return <span className="text-[13px] text-[#64748B]">—</span>;
  return (
    <div className="min-w-0 whitespace-nowrap leading-tight tabular-nums">
      <p className="text-[13px] text-[#142B49]">{parts.date}</p>
      <p className="mt-[3px] text-[12px] text-[#64748B]">{parts.time}</p>
    </div>
  );
}
