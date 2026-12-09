export function intersectBatchWindows(windows: Array<{ start: string; end: string }>): { start: string; end: string } {
  let start = "";
  let end = "";
  for (const w of windows) {
    if (w.start && w.start > start) start = w.start;
    if (w.end && (!end || w.end < end)) end = w.end;
  }
  return { start, end };
}

export const latestDate = (...dates: string[]): string | undefined => dates.filter(Boolean).sort().pop() || undefined;
