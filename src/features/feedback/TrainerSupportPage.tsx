"use client";

import React from "react";
import { PageHeader } from "@/components/layouts/PageHeader";
import FeedbackReceivedPage from "./FeedbackReceivedPage";

/** Trainer feedback: anonymous learner ratings and feedback for completed course deliveries. */
const TrainerSupportPage: React.FC = () => {
  return (
    <div className="flex flex-col gap-3.5 lg:h-[calc(100dvh-80px)] lg:min-h-[460px]">
      <PageHeader title="Feedback" />
      <FeedbackReceivedPage />
    </div>
  );
};

export default TrainerSupportPage;
