import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export type BadgeTone = "orange" | "green" | "red" | "amber" | "blue" | "purple" | "neutral";

const toneClasses: Record<BadgeTone, string> = {
  orange: "bg-primary-50 text-primary-900 border-primary-500/30",
  green: "bg-emerald-50 text-emerald-700 border-emerald-200",
  red: "bg-red-50 text-red-700 border-red-200",
  amber: "bg-amber-50 text-amber-800 border-amber-200",
  blue: "bg-sky-50 text-sky-700 border-sky-200",
  purple: "bg-purple-50 text-purple-700 border-purple-200",
  neutral: "bg-slate-50 text-[#475569] border-[#E5E7EB]",
};

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center rounded-[6px] border px-2 py-0.5 text-[11px] font-medium leading-4 transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-1",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-primary-500 text-white hover:bg-primary-700",
        secondary:
          "border-transparent bg-primary-50 text-primary-900 hover:bg-primary-100",
        destructive:
          "border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline: "text-[#141413] border-[#E5E7EB] bg-white",
        success:
          "border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
        warning:
          "border-amber-200 bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
        info:
          "border-sky-200 bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {
  tone?: BadgeTone;
}

function Badge({ className, variant, tone, ...props }: BadgeProps) {
  if (tone) {
    return (
      <div
        className={cn(
          "inline-flex w-fit shrink-0 items-center justify-center gap-1 rounded-[6px] border px-2 py-0.5 text-[11px] font-medium leading-4",
          toneClasses[tone],
          className
        )}
        {...props}
      />
    );
  }

  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
