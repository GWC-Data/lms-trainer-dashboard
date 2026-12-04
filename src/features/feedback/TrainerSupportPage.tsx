"use client";

import React from "react";
import { ShieldCheck } from "lucide-react";
import FeedbackReceivedPage from "./FeedbackReceivedPage";

/** Trainer feedback: anonymous learner ratings and feedback for completed course deliveries. */
const TrainerSupportPage: React.FC = () => {
  return (
    <div className="form-enter flex min-w-0 flex-col gap-4 rounded-[12px] bg-[#F7F8FA] p-3 sm:p-5">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="text-[24px] font-semibold leading-8 text-[#1F2937]">Feedback</h1>
        <p className="inline-flex items-center gap-1.5 text-[12px] leading-4 text-[#64748B]">
          <ShieldCheck className="h-4 w-4 shrink-0 stroke-[1.75]" aria-hidden="true" />
          Anonymous learner feedback
        </p>
      </header>
      <FeedbackReceivedPage />
    </div>
  );
};

export default TrainerSupportPage;
