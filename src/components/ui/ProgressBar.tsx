import { cn } from "@/lib/utils";

interface ProgressBarProps {
  value: number;
  className?: string;
  trackClassName?: string;
  barClassName?: string;
}

export function ProgressBar({
  value,
  className,
  trackClassName,
  barClassName,
}: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div
      className={cn(
        "h-2 w-full overflow-hidden rounded-full bg-primary-50",
        trackClassName,
        className
      )}
    >
      <div
        className={cn(
          "h-full rounded-full bg-primary-500 transition-all duration-500",
          barClassName
        )}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
