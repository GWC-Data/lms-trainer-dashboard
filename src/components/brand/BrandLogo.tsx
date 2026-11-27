import Image from "next/image";
import { cn } from "@/lib/utils";

/** logo.png is 2000x415. */
const LOCKUP_RATIO = 2000 / 415;

interface BrandLogoProps {
  /** Show only the circular TC symbol (collapsed sidebar). */
  collapsed?: boolean;
  /** Small secondary label under the brand, e.g. "Trainer Portal". */
  portalLabel?: string;
  className?: string;
  /** Height of the symbol/lockup in px. */
  height?: number;
}

/**
 * Approved TeqCertify brand. Uses the original lockup (logo.png: coral TC
 * symbol + "Teq" charcoal / "Certify" coral wordmark, 2000x415) and the
 * original symbol (favicon.png). Never stretched: only height is set.
 */
export function BrandLogo({ collapsed = false, portalLabel, className, height = 30 }: BrandLogoProps) {
  return (
    <div className={cn("flex min-w-0 flex-col justify-center", className)}>
      {collapsed ? (
        <Image src="/assets/favicon.png" alt="TeqCertify" width={height} height={height} className="object-contain" style={{ height, width: height }} priority />
      ) : (
        <Image src="/assets/logo.png" alt="TeqCertify" width={Math.round(height * LOCKUP_RATIO)} height={height} className="object-contain object-left" style={{ height, width: Math.round(height * LOCKUP_RATIO) }} priority />
      )}
      {portalLabel && !collapsed && (
        <span className="mt-0.5 pl-0.5 text-[10px] font-medium leading-none text-[#A49288]">{portalLabel}</span>
      )}
    </div>
  );
}
