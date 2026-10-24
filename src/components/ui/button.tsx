import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[3px] text-sm font-semibold tracking-[0.01em] transition-[transform,background-color,border-color,color,box-shadow] duration-200 ease-[cubic-bezier(.22,1,.36,1)] disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-[#1D4B37]/30 focus-visible:ring-[3px] focus-visible:ring-offset-0 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40",
  {
    variants: {
      variant: {
        default:
          "bg-[#1D4B37] text-[#FFFFFF] shadow-[inset_0_1px_0_rgb(255_255_255/0.16),inset_0_-1px_0_rgb(0_0_0/0.18),0_1px_1px_rgb(17_22_20/0.14)] hover:bg-[#123527] hover:-translate-y-px",
        destructive:
          "bg-[#A3362A] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.16),inset_0_-1px_0_rgb(0_0_0/0.18),0_1px_1px_rgb(17_22_20/0.14)] hover:bg-[#8A2C22] hover:-translate-y-px",
        outline:
          "rounded-[3px] border border-border/90 bg-card text-foreground shadow-sm hover:-translate-y-px hover:border-[#1D4B37]/40 hover:shadow-[0_8px_20px_-12px_rgb(60_40_50/0.3)] dark:bg-card/70",
        secondary:
          "bg-secondary text-secondary-foreground shadow-sm hover:-translate-y-px hover:bg-secondary/80 hover:shadow-[0_8px_20px_-12px_rgb(60_40_50/0.3)]",
        ghost:
          "font-medium text-muted-foreground hover:bg-[rgb(18_51_62/0.06)] hover:text-foreground active:scale-[0.98] dark:hover:bg-white/[0.06]",
        link: "rounded-md font-medium text-brand underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 px-6 py-2 has-[>svg]:px-5",
        sm: "h-9 gap-1.5 px-4 text-[14.5px] has-[>svg]:px-3.5",
        lg: "h-[52px] px-8 text-[15px] has-[>svg]:px-7",
        icon: "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot : "button"

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
