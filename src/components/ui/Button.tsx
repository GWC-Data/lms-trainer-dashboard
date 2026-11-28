import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-lg text-control font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50 ring-offset-background select-none",
  {
    variants: {
      variant: {
        default:
          "rounded-xl bg-[linear-gradient(135deg,#F36B16_0%,#E85D0B_100%)] text-white font-semibold shadow-[0_2px_8px_rgba(243,107,22,0.22)] hover:bg-[linear-gradient(135deg,#E85D0B_0%,#D45106_100%)] hover:shadow-[0_4px_12px_rgba(243,107,22,0.28)] active:bg-[linear-gradient(135deg,#D45106_0%,#BF4704_100%)] disabled:bg-none disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none transition-all duration-150 motion-reduce:transition-none",
        destructive:
          "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90",
        outline:
          "border border-[#F2DED2] bg-white text-[#172B45] hover:bg-[#FFF7F2] hover:text-[#F36B16] hover:border-[#F36B16]/40",
        secondary:
          "bg-[#FFF7F2] text-[#172B45] hover:bg-[#FFF1E8]",
        ghost: "text-[#64748B] hover:bg-[#FFF1E8] hover:text-[#F36B16]",
        link: "text-[#F36B16] underline-offset-4 hover:underline",
      },
      size: {
        default: "h-control px-3.5 py-1.5",
        sm: "h-control-sm rounded-md px-3 text-control",
        lg: "h-10 rounded-lg px-6 text-control",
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
