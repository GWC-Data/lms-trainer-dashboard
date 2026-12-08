/**
 * The dates every one of the given batches covers: the latest start and the earliest end (YYYY-MM-DD, "" when there is
 * nothing to bound by). Used to limit date pickers to the batch's run when content or sessions are scheduled for it.
 */
export function intersectBatchWindows(windows: Array<{ start: string; end: string }>): { start: string; end: string } {
  let start = "";
  let end = "";
  for (const w of windows) {
    if (w.start && w.start > start) start = w.start;
    if (w.end && (!end || w.end < end)) end = w.end;
  }
  return { start, end };
}

/** The later of the given dates (empty ones ignored), or undefined when none is set. */
export const latestDate = (...dates: string[]): string | undefined => dates.filter(Boolean).sort().pop() || undefined;
