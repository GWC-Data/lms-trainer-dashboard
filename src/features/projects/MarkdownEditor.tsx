"use client";

import { useRef, type ReactNode } from "react";
import { Bold, Italic, Link2, List, ListOrdered } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Lightweight Markdown editor: a textarea plus a toolbar that wraps the selection (**bold**, _italic_, "- ", "1. ",
 * [text](url)). The value is stored as plain Markdown text; MarkdownText renders it.
 */

type Edit = { value: string; start: number; end: number };

const wrap = (value: string, start: number, end: number, before: string, after: string, fallback: string): Edit => {
  const chosen = value.slice(start, end) || fallback;
  const next = value.slice(0, start) + before + chosen + after + value.slice(end);
  return { value: next, start: start + before.length, end: start + before.length + chosen.length };
};

/** Prefix every selected line (or the current one) with a list marker; a second press removes it. */
const prefixLines = (value: string, start: number, end: number, marker: (index: number) => string): Edit => {
  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  const nl = value.indexOf("\n", end);
  const lineEnd = nl === -1 ? value.length : nl;
  const lines = value.slice(lineStart, lineEnd).split("\n");
  const marked = lines.every((line, i) => line.startsWith(marker(i)));
  const out = lines.map((line, i) => (marked ? line.slice(marker(i).length) : marker(i) + line)).join("\n");
  return { value: value.slice(0, lineStart) + out + value.slice(lineEnd), start: lineStart, end: lineStart + out.length };
};

export function MarkdownEditor({
  id,
  value,
  onChange,
  onBlur,
  max,
  placeholder,
  invalid,
  describedBy,
  disabled,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  max: number;
  placeholder?: string;
  invalid?: boolean;
  describedBy?: string;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  const apply = (build: (v: string, s: number, e: number) => Edit) => {
    const el = ref.current;
    if (!el || disabled) return;
    const edit = build(value, el.selectionStart, el.selectionEnd);
    if (edit.value.length > max) return;
    onChange(edit.value);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(edit.start, edit.end);
    });
  };

  const tools: Array<{ label: string; icon: ReactNode; run: () => void }> = [
    { label: "Bold", icon: <Bold className="h-[15px] w-[15px]" />, run: () => apply((v, s, e) => wrap(v, s, e, "**", "**", "bold text")) },
    { label: "Italic", icon: <Italic className="h-[15px] w-[15px]" />, run: () => apply((v, s, e) => wrap(v, s, e, "_", "_", "italic text")) },
    { label: "Bulleted list", icon: <List className="h-[15px] w-[15px]" />, run: () => apply((v, s, e) => prefixLines(v, s, e, () => "- ")) },
    { label: "Numbered list", icon: <ListOrdered className="h-[15px] w-[15px]" />, run: () => apply((v, s, e) => prefixLines(v, s, e, (i) => `${i + 1}. `)) },
    {
      label: "Link",
      icon: <Link2 className="h-[15px] w-[15px]" />,
      run: () =>
        apply((v, s, e) => {
          const text = v.slice(s, e) || "link text";
          const url = "https://";
          const next = `${v.slice(0, s)}[${text}](${url})${v.slice(e)}`;
          const urlStart = s + text.length + 3;
          return { value: next, start: urlStart, end: urlStart + url.length };
        }),
    },
  ];

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-[6px] border bg-white transition-colors focus-within:border-[#DE896A] focus-within:ring-2 focus-within:ring-[#DE896A]/15",
        invalid ? "border-destructive" : "border-[#E5E7EB]"
      )}
    >
      <div role="toolbar" aria-label="Formatting" className="flex h-[34px] items-center gap-0.5 border-b border-[#E5E7EB] bg-white px-1.5">
        {tools.map((tool) => (
          <button
            key={tool.label}
            type="button"
            aria-label={tool.label}
            title={tool.label}
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={tool.run}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[4px] text-[#374151] transition-colors hover:bg-[#F3F4F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]/60 active:bg-[#FDF3F0] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {tool.icon}
          </button>
        ))}
      </div>
      <textarea
        ref={ref}
        id={id}
        value={value}
        maxLength={max}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        className="block h-[170px] w-full resize-none bg-transparent px-3 pb-7 pt-2.5 text-[13px] leading-5 text-[#142B49] placeholder:text-[#9CA3AF] focus:outline-none disabled:cursor-not-allowed"
      />
      <span className="pointer-events-none absolute bottom-1.5 right-3 text-[12px] tabular-nums text-[#64748B]" aria-live="polite">
        {value.length.toLocaleString("en-US")} / {max.toLocaleString("en-US")}
      </span>
    </div>
  );
}
