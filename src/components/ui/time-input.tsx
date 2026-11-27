"use client";
import * as React from "react";
import { cn } from "@/lib/utils";

const pad = (n: number) => String(n).padStart(2, "0");

/** "HH:MM" (24h, what the backend stores) to "10:00 AM". */
export const formatTime12 = (value?: string | null): string => {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(value ?? ""));
  if (!match) return "";
  const h = Number(match[1]);
  return `${h % 12 === 0 ? 12 : h % 12}:${match[2]} ${h >= 12 ? "PM" : "AM"}`;
};

export interface TimeInputProps {
  id?: string;
  value: string; // "HH:MM" 24h or ""
  onChange: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  label: string;
}

const selectClass = "h-control rounded-lg border border-input bg-card px-2 text-control tabular-nums focus-visible:outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50";

/**
 * Accessible time selector: hour (1-12), minute and AM/PM as three native selects.
 * Unlike the browser time wheel, AM/PM is always visible, and the value stays the
 * backend 24-hour HH:MM string.
 */
export function TimeInput({ id, value, onChange, disabled, invalid, describedBy, label }: TimeInputProps) {
  const match = /^(\d{1,2}):(\d{2})/.exec(value);
  const h24 = match ? Number(match[1]) : null;
  const minute = match ? match[2] : "";
  const meridiem = h24 === null ? "" : h24 >= 12 ? "PM" : "AM";
  const hour12 = h24 === null ? "" : String(h24 % 12 === 0 ? 12 : h24 % 12);

  const emit = (h: string, m: string, mer: string) => {
    if (!h || !m || !mer) { onChange(""); return; }
    const base = Number(h) % 12;
    onChange(`${pad(mer === "PM" ? base + 12 : base)}:${m}`);
  };
  const minutes = Array.from({ length: 12 }, (_, i) => pad(i * 5));
  const minuteOptions = minute && !minutes.includes(minute) ? [...minutes, minute].sort() : minutes;
  return (
    <div role="group" aria-label={label} aria-describedby={describedBy} className={cn("flex items-center gap-1.5", invalid && "rounded-lg ring-1 ring-destructive")}>
      <select id={id} aria-label={`${label} hour`} disabled={disabled} className={selectClass} value={hour12} onChange={(e) => emit(e.target.value, minute || "00", meridiem || "AM")}>
        <option value="">--</option>
        {Array.from({ length: 12 }, (_, i) => String(i + 1)).map((h) => <option key={h} value={h}>{h}</option>)}
      </select>
      <span aria-hidden="true" className="text-muted-foreground">:</span>
      <select aria-label={`${label} minute`} disabled={disabled} className={selectClass} value={minute} onChange={(e) => emit(hour12 || "12", e.target.value, meridiem || "AM")}>
        <option value="">--</option>
        {minuteOptions.map((m) => <option key={m} value={m}>{m}</option>)}
      </select>
      <select aria-label={`${label} AM or PM`} disabled={disabled} className={selectClass} value={meridiem} onChange={(e) => emit(hour12 || "12", minute || "00", e.target.value)}>
        <option value="">--</option>
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
}
