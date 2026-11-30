import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-xl text-control font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6500] focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50 ring-offset-background select-none",
  {
    variants: {
      variant: {
        default:
          "border-0 bg-[linear-gradient(135deg,#FF9A3D_0%,#FF6B00_55%,#F45100_100%)] text-white font-semibold shadow-[0_3px_10px_rgba(244,81,0,0.24)] hover:bg-[linear-gradient(135deg,#FF8A24_0%,#F25C00_55%,#DC4600_100%)] hover:shadow-[0_6px_16px_rgba(244,81,0,0.34)] active:bg-[linear-gradient(135deg,#EB7A1A_0%,#E05000_55%,#C73D00_100%)] active:scale-[0.98] disabled:bg-none disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none transition-all duration-200 motion-reduce:transition-none",
        destructive:
          "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90",
        outline:
          "border border-[#F3E3D9] bg-white text-[#102747] hover:bg-[#FFF0E6] hover:text-[#FF6500] hover:border-[#FF6500]/40",
        secondary:
          "bg-[#FFF0E6] text-[#102747] hover:bg-[#FFE6D5]",
        ghost: "text-[#64748B] hover:bg-[#FFF0E6] hover:text-[#FF6500]",
        link: "text-[#FF6500] underline-offset-4 hover:underline",
      },
      size: {
        default: "h-control px-3.5 py-1.5",
        sm: "h-control-sm rounded-lg px-3 text-control",
        lg: "h-10 rounded-xl px-6 text-control",
        icon: "h-control w-9",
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
