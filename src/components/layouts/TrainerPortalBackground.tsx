import React from "react";

/**
 * Exact replication of the approved Courses reference background for all Trainer Portal pages.
 * Contains only:
 * 1. Light warm white-to-peach base gradient
 * 2. Top-right corner dotted pattern
 * 3. Upper curved flowing wave band & fine parallel lines
 * 4. Upper-right graduation cap & stacked books illustration
 * 5. Bottom-left and bottom-right corner dotted patterns
 * 6. Two subtle floating peach circles near the bottom
 * 7. Flowing layered peach waves at the bottom
 */
export function TrainerPortalBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none bg-[#FFFCFA] opacity-75"
    >
      {/* Upper curved flowing wave band + fine parallel lines */}
      <svg
        className="absolute inset-x-0 top-0 h-56 w-full"
        viewBox="0 0 1440 224"
        fill="none"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="refTopBand" x1="0.2" y1="0" x2="1" y2="0.6">
            <stop offset="0%" stopColor="#FFEADF" stopOpacity="0.12" />
            <stop offset="50%" stopColor="#FFE2CE" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#FFD9BE" stopOpacity="0.24" />
          </linearGradient>
        </defs>
        <path
          d="M280,0 C470,92 670,12 880,68 C1080,122 1260,110 1440,54 L1440,0 Z"
          fill="url(#refTopBand)"
        />
        <path
          d="M360,0 C555,104 720,24 930,88 C1130,148 1280,126 1440,72"
          stroke="#F4B284"
          strokeOpacity="0.28"
          strokeWidth="1"
        />
        <path
          d="M395,0 C585,112 750,32 955,96 C1150,154 1295,132 1440,80"
          stroke="#F4B284"
          strokeOpacity="0.24"
          strokeWidth="1"
        />
        <path
          d="M430,0 C615,120 780,40 980,104 C1170,160 1310,138 1440,88"
          stroke="#F4B284"
          strokeOpacity="0.2"
          strokeWidth="1"
        />
        <path
          d="M465,0 C645,128 810,48 1005,112 C1190,166 1325,144 1440,96"
          stroke="#F4B284"
          strokeOpacity="0.17"
          strokeWidth="1"
        />
        <path
          d="M500,0 C675,136 840,56 1030,120 C1210,172 1340,150 1440,104"
          stroke="#F4B284"
          strokeOpacity="0.14"
          strokeWidth="1"
        />
        <path
          d="M535,0 C705,144 870,64 1055,128 C1230,178 1355,156 1440,112"
          stroke="#F4B284"
          strokeOpacity="0.11"
          strokeWidth="1"
        />
      </svg>

      {/* Top-right dotted pattern */}
      <svg
        className="absolute right-0 top-0 hidden h-28 w-44 sm:block"
        viewBox="0 0 176 112"
        fill="none"
      >
        <defs>
          <pattern id="refDotsTopRight" x="0" y="0" width="14" height="14" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="3" r="2" fill="#F2B892" fillOpacity="0.28" />
          </pattern>
          <linearGradient id="refDotsTopMaskGrad" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="white" stopOpacity="1" />
            <stop offset="75%" stopColor="white" stopOpacity="0.25" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </linearGradient>
          <mask id="refDotsTopMask">
            <rect width="176" height="112" fill="url(#refDotsTopMaskGrad)" />
          </mask>
        </defs>
        <rect width="176" height="112" fill="url(#refDotsTopRight)" mask="url(#refDotsTopMask)" />
      </svg>

      {/* Upper-right graduation cap and stacked books illustration */}
      <svg
        className="absolute right-14 top-9 hidden h-28 w-36 opacity-55 md:block"
        viewBox="0 0 150 120"
        fill="none"
      >
        <defs>
          <linearGradient id="refCapTop" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FCD9BE" />
            <stop offset="100%" stopColor="#F4AE7E" />
          </linearGradient>
          <linearGradient id="refBookCover" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#F9C9A7" />
            <stop offset="100%" stopColor="#F3AE7E" />
          </linearGradient>
        </defs>
        {/* Subtle ground shadow */}
        <ellipse cx="76" cy="103" rx="50" ry="6" fill="#F4C7A6" fillOpacity="0.35" />
        {/* Bottom book */}
        <path d="M24 83 C24 80 27 78 30 78 H114 C118 78 120 81 120 84 V94 C120 97 118 99 114 99 H30 C26 99 24 96 24 93 Z" fill="url(#refBookCover)" />
        <rect x="30" y="83" width="84" height="11" rx="3" fill="#FFF7F1" />
        <path d="M36 88.5 H106" stroke="#F4C29F" strokeOpacity="0.5" strokeWidth="1" />
        {/* Middle book */}
        <path d="M34 65 C34 62 37 60 40 60 H112 C115 60 118 62 118 65 V74 C118 77 115 79 112 79 H40 C37 79 34 77 34 74 Z" fill="url(#refBookCover)" fillOpacity="0.9" />
        <rect x="40" y="64.5" width="72" height="10" rx="2.5" fill="#FFFCFA" />
        {/* Graduation cap */}
        <path d="M46 43 V56 C46 60 59 64 75 64 C91 64 104 60 104 56 V43 L75 53 L46 43 Z" fill="#F5B88E" />
        <path d="M75 18 L124 35 L75 52 L26 35 L75 18 Z" fill="url(#refCapTop)" />
        <ellipse cx="75" cy="34.5" rx="4" ry="2.2" fill="#EE9E69" />
        {/* Tassel */}
        <path d="M75 34.5 L112 40 V57" stroke="#EE9E69" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="112" cy="59" r="2.6" fill="#EE9E69" />
      </svg>

      {/* Bottom-left dotted pattern */}
      <svg
        className="absolute bottom-24 left-0 hidden h-28 w-44 sm:block"
        viewBox="0 0 176 112"
        fill="none"
      >
        <defs>
          <pattern id="refDotsBottomLeft" x="0" y="0" width="14" height="14" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="3" r="2" fill="#F2B892" fillOpacity="0.32" />
          </pattern>
          <linearGradient id="refDotsBottomLeftMaskGrad" x1="0" y1="0.5" x2="1" y2="0.5">
            <stop offset="0%" stopColor="white" stopOpacity="1" />
            <stop offset="70%" stopColor="white" stopOpacity="0.3" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </linearGradient>
          <mask id="refDotsBottomLeftMask">
            <rect width="176" height="112" fill="url(#refDotsBottomLeftMaskGrad)" />
          </mask>
        </defs>
        <rect width="176" height="112" fill="url(#refDotsBottomLeft)" mask="url(#refDotsBottomLeftMask)" />
      </svg>

      {/* Bottom-right dotted pattern */}
      <svg
        className="absolute bottom-28 right-0 hidden h-28 w-44 sm:block"
        viewBox="0 0 176 112"
        fill="none"
      >
        <defs>
          <pattern id="refDotsBottomRight" x="0" y="0" width="14" height="14" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="3" r="2" fill="#F2B892" fillOpacity="0.32" />
          </pattern>
          <linearGradient id="refDotsBottomRightMaskGrad" x1="1" y1="0.5" x2="0" y2="0.5">
            <stop offset="0%" stopColor="white" stopOpacity="1" />
            <stop offset="70%" stopColor="white" stopOpacity="0.3" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </linearGradient>
          <mask id="refDotsBottomRightMask">
            <rect width="176" height="112" fill="url(#refDotsBottomRightMaskGrad)" />
          </mask>
        </defs>
        <rect width="176" height="112" fill="url(#refDotsBottomRight)" mask="url(#refDotsBottomRightMask)" />
      </svg>

      {/* Two subtle floating peach circles near the bottom */}
      <div
        className="hidden sm:block absolute bottom-[126px] left-[14%] h-5 w-5 rounded-full"
        style={{
          background: "linear-gradient(135deg, rgba(244, 174, 126, 0.52) 0%, rgba(255, 237, 224, 0.25) 100%)",
        }}
      />
      <div
        className="hidden sm:block absolute bottom-[114px] right-[21%] h-7 w-7 rounded-full"
        style={{
          background: "linear-gradient(135deg, rgba(244, 174, 126, 0.48) 0%, rgba(255, 237, 224, 0.22) 100%)",
        }}
      />

      {/* Flowing layered peach waves at the bottom */}
      <svg
        className="absolute inset-x-0 bottom-0 h-44 w-full"
        viewBox="0 0 1440 176"
        fill="none"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="refBottomWaveBack" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFE5D2" stopOpacity="0.48" />
            <stop offset="45%" stopColor="#FFF0E5" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#FFD9BD" stopOpacity="0.58" />
          </linearGradient>
          <linearGradient id="refBottomWaveMid" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFEBD9" stopOpacity="0.62" />
            <stop offset="50%" stopColor="#FFE0C9" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#FFD3B3" stopOpacity="0.68" />
          </linearGradient>
          <linearGradient id="refBottomWaveFront" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFF3EA" stopOpacity="0.78" />
            <stop offset="55%" stopColor="#FFE8D6" stopOpacity="0.68" />
            <stop offset="100%" stopColor="#FFD8BC" stopOpacity="0.75" />
          </linearGradient>
        </defs>
        <path
          d="M0,118 C180,68 350,148 560,104 C790,56 1010,148 1240,86 C1330,62 1395,52 1440,56 L1440,176 L0,176 Z"
          fill="url(#refBottomWaveBack)"
        />
        <path
          d="M0,136 C220,96 420,162 660,118 C900,74 1120,158 1340,98 C1385,86 1415,82 1440,84 L1440,176 L0,176 Z"
          fill="url(#refBottomWaveMid)"
        />
        <path
          d="M0,150 C250,122 480,174 740,136 C990,100 1200,162 1440,114 L1440,176 L0,176 Z"
          fill="url(#refBottomWaveFront)"
        />
      </svg>
    </div>
  );
}

