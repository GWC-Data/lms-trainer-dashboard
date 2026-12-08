import Image from "next/image";
import { cn } from "@/lib/utils";

const LOCKUP_RATIO = 2000 / 415;

interface BrandLogoProps {
  collapsed?: boolean;
  portalLabel?: string;
  className?: string;
  height?: number;
  accent?: "default" | "coral";
}

export function BrandLogo({
  collapsed = false,
  portalLabel,
  className,
  height = 30,
  accent = "default",
}: BrandLogoProps) {
  const symbolSrc = accent === "coral" ? "/assets/favicon-sidebar.png" : "/assets/favicon.png";
  const lockupSrc = accent === "coral" ? "/assets/logo-sidebar.png" : "/assets/logo.png";

  return (
    <div className={cn("flex min-w-0 flex-col justify-center", className)}>
      {collapsed ? (
        <Image src={symbolSrc} alt="TeqCertify" width={height} height={height} className="object-contain" style={{ height, width: height }} priority />
      ) : (
        <Image src={lockupSrc} alt="TeqCertify" width={Math.round(height * LOCKUP_RATIO)} height={height} className="object-contain object-left" style={{ height, width: Math.round(height * LOCKUP_RATIO) }} priority />
      )}
      {portalLabel && !collapsed && (
        <span className="mt-0.5 pl-0.5 text-[10px] font-medium leading-none text-[#A49288]">{portalLabel}</span>
      )}
    </div>
  );
}
