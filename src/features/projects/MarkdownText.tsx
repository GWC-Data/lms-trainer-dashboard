"use client";

import Markdown from "react-markdown";

/** Renders a project description (Markdown text). Raw HTML is not interpreted; links open in a new tab. */
export function MarkdownText({ children, className }: { children: string; className?: string }) {
  return (
    <div className={className}>
      <Markdown
        components={{
          a: ({ href, children: label }) => (
            <a href={href} target="_blank" rel="noopener noreferrer" className="font-medium text-[#8C4438] underline underline-offset-2">
              {label}
            </a>
          ),
          p: ({ children: c }) => <p className="my-2 first:mt-0 last:mb-0">{c}</p>,
          ul: ({ children: c }) => <ul className="my-2 list-disc space-y-1 pl-5">{c}</ul>,
          ol: ({ children: c }) => <ol className="my-2 list-decimal space-y-1 pl-5">{c}</ol>,
        }}
      >
        {children}
      </Markdown>
    </div>
  );
}
