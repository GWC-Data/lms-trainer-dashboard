import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-[6px] text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50 ring-offset-background select-none motion-reduce:transition-none",
  {
    variants: {
      variant: {
        default:
          "border-0 bg-primary-500 text-white font-medium hover:bg-primary-700 active:bg-primary-800 disabled:bg-slate-200 disabled:text-slate-400",
        destructive:
          "bg-destructive text-destructive-foreground font-medium hover:bg-destructive/90",
        outline:
          "border border-[#E5E7EB] bg-white text-[#141413] font-medium hover:bg-primary-50 hover:text-primary-800 hover:border-primary-500/50",
        secondary:
          "bg-primary-50 text-[#141413] font-medium hover:bg-primary-100 hover:text-primary-800",
        ghost: "text-[#64748B] font-medium hover:bg-primary-50 hover:text-primary-800",
        link: "text-primary-800 font-medium underline-offset-4 hover:text-primary-700 hover:underline",
      },
      size: {
        default: "h-9 rounded-[6px] px-3.5 py-1.5 max-sm:min-h-11",
        sm: "h-8 rounded-[6px] px-3 text-[13px] max-sm:min-h-11",
        lg: "h-10 rounded-[6px] px-6 text-[14px] max-sm:min-h-11",
        icon: "h-9 w-9 shrink-0 rounded-[6px] max-sm:min-h-11 max-sm:min-w-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  isLoading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      asChild = false,
      isLoading = false,
      children,
      disabled,
      ...props
    },
    ref
  ) => {
    if (asChild) {
      return (
        <Slot
          className={cn(buttonVariants({ variant, size, className }))}
          ref={ref}
          {...props}
        >
          {children}
        </Slot>
      );
    }

    return (
      <button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || isLoading}
        {...props}
      >
        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin text-current" />}
        {children}
      </button>
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
