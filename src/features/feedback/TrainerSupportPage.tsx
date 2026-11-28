"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";
import FeedbackReceivedPage from "./FeedbackReceivedPage";
import QuestionsInbox from "./QuestionsInbox";

type Tab = "questions" | "feedback";
const TABS: { id: Tab; label: string }[] = [
  { id: "questions", label: "Questions from trainees" },
  { id: "feedback", label: "Feedback & summary" },
];

/** Trainer support: the questions trainees ask (read and reply) and the anonymous feedback they send, with its summary. */
const TrainerSupportPage: React.FC = () => {
  const [tab, setTab] = useState<Tab>("questions");
  return (
    <div className="space-y-5">
      <div role="tablist" aria-label="Trainee communication" className="flex gap-1 rounded-xl border border-border bg-card p-1 shadow-sm">
        {TABS.map((item, index) => (
          <button
            key={item.id}
            id={`support-tab-${item.id}`}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            aria-controls="support-panel"
            tabIndex={tab === item.id ? 0 : -1}
            onClick={() => setTab(item.id)}
            onKeyDown={(event) => {
              if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
              event.preventDefault();
              const next = TABS[(index + 1) % TABS.length];
              setTab(next.id);
              document.getElementById(`support-tab-${next.id}`)?.focus();
            }}
            className={cn("min-h-[40px] flex-1 rounded-lg px-4 text-sm font-medium transition-colors sm:flex-none", tab === item.id ? "bg-orange-50 text-orange-700" : "text-muted-foreground hover:bg-muted")}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div id="support-panel" role="tabpanel" aria-labelledby={`support-tab-${tab}`}>
        {tab === "questions" ? <QuestionsInbox /> : <FeedbackReceivedPage />}
      </div>
    </div>
  );
};

export default TrainerSupportPage;
