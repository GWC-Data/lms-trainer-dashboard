import React from "react";

/**
 * Clean warm blush page backdrop (#FDF1EE) for all Trainer Portal pages.
 * Keeps white cards, tables, and content surfaces clearly separated.
 */
export function TrainerPortalBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 select-none bg-[#FDF1EE]"
      style={{
        backgroundImage: "linear-gradient(180deg, #FDF3F0 0%, #FDF1EE 100%)",
      }}
    />
  );
}
