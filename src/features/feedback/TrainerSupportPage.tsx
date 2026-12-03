"use client";

import React from "react";
import { PageHeader } from "@/components/layouts/PageHeader";
import FeedbackReceivedPage from "./FeedbackReceivedPage";

/** Trainer feedback: anonymous learner ratings and feedback for completed course deliveries. */
const TrainerSupportPage: React.FC = () => {
  return (
    <div className="flex min-w-0 flex-col gap-3 sm:gap-4">
      <PageHeader title="Feedback" subtitle="Anonymous ratings and comments from learners in your completed course deliveries." />
      <FeedbackReceivedPage />
    </div>
  );
};

export default TrainerSupportPage;
