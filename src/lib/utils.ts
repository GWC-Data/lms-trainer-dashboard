import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Removes noisy backend metadata prefixes/suffixes (e.g. course IDs or UUID hashes)
 * from entity titles and names for clean visual presentation.
 */
export function cleanDisplayString(str?: string | null): string {
  if (!str) return "";
  return str
    .replace(/\s*-\s*cid-[a-zA-Z0-9_-]+/gi, "")
    .replace(/\s*-\s*[0-9a-fA-F-]{36}/gi, "")
    .replace(/^cid-[a-zA-Z0-9_-]+\s*/gi, "")
    .trim();
}

/**
 * Triggers a file download in the browser given an object URL or remote URL and filename.
 */
export function triggerDownload(url: string, filename: string): void {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}


import { dateOnly } from "@/lib/dateOnly";

/** Calendar day (YYYY-MM-DD) of a backend date-only value; see lib/dateOnly.ts. */
export function sessionDateToYmd(value?: string | null): string {
  return dateOnly(value);
}
