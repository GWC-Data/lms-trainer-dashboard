import React from "react";

/**
 * Minimal, enterprise flowing-wave background for all Trainer Portal pages:
 * 1. Warm-white (#FFFCFA) canvas with soft blush-pink (#FFF3F0) and pale peach radial lighting
 * 2. Top-right translucent flowing wave ribbons + 8 fine parallel curved hairline strokes
 * 3. Bottom-left low overlapping organic wave layers fading smoothly toward the center
 */
export function TrainerPortalBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none bg-[#FFFCFA]"
      style={{
        backgroundImage: [
          "radial-gradient(48% 42% at 6% 24%, rgba(255, 229, 214, 0.42) 0%, rgba(255, 243, 240, 0.22) 55%, rgba(255, 252, 250, 0) 100%)",
          "radial-gradient(50% 40% at 92% 10%, rgba(255, 212, 181, 0.24) 0%, rgba(255, 248, 243, 0.12) 60%, rgba(255, 252, 250, 0) 100%)",
          "radial-gradient(55% 38% at 18% 96%, rgba(255, 243, 240, 0.55) 0%, rgba(255, 252, 250, 0) 100%)",
        ].join(", "),
      }}
    >
      {/* Top-Right Flowing Wave Ribbons + Parallel Curves */}
      <svg
        className="absolute right-0 top-0 h-[230px] w-[92%] max-w-[1120px] sm:h-[260px]"
        viewBox="0 0 1120 260"
        fill="none"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="waveTopRibbonA" x1="0.15" y1="0" x2="1" y2="0.65">
            <stop offset="0%" stopColor="#FFE5D6" stopOpacity="0.22" />
            <stop offset="48%" stopColor="#FFD4B5" stopOpacity="0.46" />
            <stop offset="85%" stopColor="#FF9A52" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#FFD4B5" stopOpacity="0.18" />
          </linearGradient>
          <linearGradient id="waveTopRibbonB" x1="0.2" y1="0.1" x2="1" y2="0.5">
            <stop offset="0%" stopColor="#FFF8F3" stopOpacity="0.15" />
            <stop offset="45%" stopColor="#FFE5D6" stopOpacity="0.52" />
            <stop offset="82%" stopColor="#FF9A52" stopOpacity="0.30" />
            <stop offset="100%" stopColor="#FFF3F0" stopOpacity="0.12" />
          </linearGradient>
          <linearGradient id="waveTopStroke" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FF9A52" stopOpacity="0.10" />
            <stop offset="45%" stopColor="#FF9A52" stopOpacity="0.52" />
            <stop offset="100%" stopColor="#FFD4B5" stopOpacity="0.25" />
          </linearGradient>
        </defs>

        {/* Primary upper diagonal-to-crest translucent ribbon */}
        <path
          d="M270,0 C395,86 525,184 670,174 C805,165 920,66 1120,76 L1120,28 C960,6 835,105 685,112 C565,118 440,56 320,0 Z"
          fill="url(#waveTopRibbonA)"
        />

        {/* Secondary lighter crest ribbon */}
        <path
          d="M415,12 C530,96 635,174 765,152 C880,132 970,38 1120,46 L1120,98 C985,84 895,168 745,176 C605,184 495,102 355,14 Z"
          fill="url(#waveTopRibbonB)"
        />

        {/* Luminous highlight rim along main curves */}
        <path
          d="M225,0 C380,98 515,186 675,174 C815,164 935,64 1120,76"
          stroke="#FFF8F3"
          strokeOpacity="0.85"
          strokeWidth="1.25"
        />
        <path
          d="M325,12 C480,104 600,148 725,122 C845,98 965,24 1120,38"
          stroke="#FF9A52"
          strokeOpacity="0.34"
          strokeWidth="1"
        />

        {/* 8 fine parallel curved lines beneath the upper-right crest */}
        <path
          d="M735,166 C825,176 905,110 1005,78 C1050,64 1088,68 1120,82"
          stroke="url(#waveTopStroke)"
          strokeWidth="0.95"
        />
        <path
          d="M748,166 C835,186 912,126 1010,88 C1054,72 1090,74 1120,90"
          stroke="url(#waveTopStroke)"
          strokeWidth="0.9"
        />
        <path
          d="M760,165 C844,195 920,142 1015,99 C1058,80 1092,82 1120,98"
          stroke="url(#waveTopStroke)"
          strokeWidth="0.85"
        />
        <path
          d="M774,164 C854,204 930,158 1022,111 C1062,91 1094,92 1120,107"
          stroke="url(#waveTopStroke)"
          strokeWidth="0.85"
        />
        <path
          d="M788,164 C864,212 940,174 1028,125 C1066,104 1096,104 1120,117"
          stroke="url(#waveTopStroke)"
          strokeWidth="0.8"
        />
        <path
          d="M804,165 C876,220 952,190 1036,141 C1072,120 1098,118 1120,128"
          stroke="url(#waveTopStroke)"
          strokeWidth="0.75"
        />
        <path
          d="M820,166 C890,226 966,204 1044,158 C1078,137 1100,134 1120,141"
          stroke="url(#waveTopStroke)"
          strokeWidth="0.7"
        />
        <path
          d="M838,168 C906,232 982,216 1054,176 C1084,156 1104,150 1120,154"
          stroke="url(#waveTopStroke)"
          strokeWidth="0.65"
        />
      </svg>

      {/* Bottom-Left Layered Organic Waves */}
      <svg
        className="absolute bottom-0 left-0 h-[190px] w-[88%] max-w-[1180px] sm:h-[220px]"
        viewBox="0 0 1180 220"
        fill="none"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="waveBottomLayerA" x1="0" y1="0.2" x2="0.88" y2="0.9">
            <stop offset="0%" stopColor="#FFD4B5" stopOpacity="0.46" />
            <stop offset="35%" stopColor="#FFE5D6" stopOpacity="0.34" />
            <stop offset="78%" stopColor="#FFF3F0" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#FFFCFA" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="waveBottomLayerB" x1="0" y1="0.3" x2="0.82" y2="1">
            <stop offset="0%" stopColor="#FF9A52" stopOpacity="0.24" />
            <stop offset="30%" stopColor="#FFD4B5" stopOpacity="0.34" />
            <stop offset="72%" stopColor="#FFE5D6" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#FFFCFA" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="waveBottomLayerC" x1="0" y1="0.5" x2="0.7" y2="1">
            <stop offset="0%" stopColor="#FFE5D6" stopOpacity="0.40" />
            <stop offset="60%" stopColor="#FFF8F3" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#FFFCFA" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="waveBottomRim" x1="0" y1="0" x2="0.85" y2="1">
            <stop offset="0%" stopColor="#FF9A52" stopOpacity="0.42" />
            <stop offset="55%" stopColor="#FFD4B5" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#FFFCFA" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Back translucent curve */}
        <path
          d="M0,44 C155,88 295,148 470,136 C650,124 810,164 1020,220 L0,220 Z"
          fill="url(#waveBottomLayerA)"
        />

        {/* Intersecting mid wave ribbon */}
        <path
          d="M0,126 C165,152 290,84 480,118 C640,148 770,186 920,220 L0,220 Z"
          fill="url(#waveBottomLayerB)"
        />

        {/* Foreground warm highlight veil */}
        <path
          d="M0,166 C190,150 340,182 540,220 L0,220 Z"
          fill="url(#waveBottomLayerC)"
        />

        {/* Smooth intersecting curve highlights */}
        <path
          d="M0,44 C155,88 295,148 470,136 C650,124 810,164 1020,220"
          stroke="url(#waveBottomRim)"
          strokeWidth="1.15"
        />
        <path
          d="M0,126 C165,152 290,84 480,118 C640,148 770,186 920,220"
          stroke="#FFF8F3"
          strokeOpacity="0.85"
          strokeWidth="1.25"
        />
      </svg>
    </div>
  );
}

