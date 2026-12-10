import React from "react";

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
