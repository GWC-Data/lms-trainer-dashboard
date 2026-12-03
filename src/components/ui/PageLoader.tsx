import React from "react";
import Image from "next/image";
import { BarChart3, BookOpen, Calendar, GraduationCap } from "lucide-react";
import { TrainerPortalBackground } from "@/components/layouts/TrainerPortalBackground";
import styles from "./PageLoader.module.css";

interface PageLoaderProps {
  /** Accessible name only; no visible loading text is shown. */
  label?: string;
  sublabel?: string;
  fullScreen?: boolean;
}

const ORBIT_ICONS = [
  { Icon: GraduationCap, angle: 0, name: "Courses", delay: "0s" },
  { Icon: BookOpen, angle: 90, name: "Learning materials", delay: "-1s" },
  { Icon: Calendar, angle: 180, name: "Calendar", delay: "-2s" },
  { Icon: BarChart3, angle: 270, name: "Reports", delay: "-3s" },
];

/**
 * Shared Trainer Portal loader: a stationary logo inside two counter-rotating orbits, with four upright, gently
 * floating icons. Centred with flexbox in whatever container renders it (the viewport when fullScreen, otherwise
 * the content area). Pure CSS transform animation; honours prefers-reduced-motion.
 */
export function PageLoader({ label = "Loading", sublabel = "Trainer Portal", fullScreen = true }: PageLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label}
      className={
        fullScreen
          ? "relative flex min-h-dvh w-full items-center justify-center overflow-hidden bg-[#FDF1EE] px-4 py-8"
          : "relative flex h-full min-h-[60vh] w-full items-center justify-center overflow-hidden px-4 py-8"
      }
    >
      {fullScreen && (
        <>
          <TrainerPortalBackground />
          <div
            aria-hidden="true"
            className={`${styles.bgDrift} pointer-events-none absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-80 blur-3xl sm:h-[520px] sm:w-[520px]`}
            style={{
              background:
                "radial-gradient(circle, rgba(250, 225, 217, 0.72) 0%, rgba(253, 243, 240, 0.38) 45%, rgba(253, 241, 238, 0) 75%)",
            }}
          />
        </>
      )}

      <div className="relative z-10 flex flex-col items-center text-center">
        <div className={styles.stage} aria-hidden="true">
          <span className={`${styles.fill} ${styles.glow}`} />
          <span className={`${styles.fill} ${styles.ripple}`} />
          <span className={`${styles.fill} ${styles.ripple} ${styles.ripple2}`} />
          <span className={`${styles.fill} ${styles.ringOuter}`} />
          <span className={`${styles.fill} ${styles.ringInner}`} />
          <span className={`${styles.fill} ${styles.particle}`} />
          <span className={`${styles.fill} ${styles.particleDot}`} />

          <div className={`${styles.fill} ${styles.outerSpin}`}>
            {ORBIT_ICONS.map(({ Icon, angle, name, delay }) => (
              <div key={name} className={styles.slot} style={{ ["--a" as string]: `${angle}deg` }}>
                <div className={styles.upright}>
                  <div className={`${styles.float} text-[#DE896A]`} style={{ ["--d" as string]: delay }}>
                    <Icon className="h-[17px] w-[17px] stroke-[1.8]" />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className={styles.logo}>
            <Image
              src="/assets/favicon-sidebar.png"
              alt=""
              width={44}
              height={44}
              priority
              className="h-[44px] w-[44px] object-contain"
            />
          </div>
        </div>

        <div className={`${styles.enter} mt-5 flex flex-col items-center`}>
          <p className="text-[24px] font-semibold leading-none tracking-[-0.02em] text-[#141413]">
            Teq<span className="text-primary-500">Certify</span>
          </p>
          {sublabel && (
            <p className="mt-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#64748B]">{sublabel}</p>
          )}
        </div>
      </div>
    </div>
  );
}
