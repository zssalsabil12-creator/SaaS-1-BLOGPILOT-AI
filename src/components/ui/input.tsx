import * as React from "react"

import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "file:text-foreground placeholder:text-muted-foreground selection:bg-brand/15 selection:text-foreground flex h-11 w-full min-w-0 rounded-[6px] border border-border/90 bg-card px-4 py-2 text-base text-foreground shadow-sm transition-[border-color,box-shadow,background-color] duration-200 ease-[cubic-bezier(.22,1,.36,1)] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
        "hover:border-brand/25 focus-visible:border-brand/60 focus-visible:bg-[#FFFFFF] focus-visible:ring-brand/15 focus-visible:ring-[3px] focus-visible:ring-offset-0 dark:bg-card/60 dark:focus-visible:bg-card/80",
        "aria-invalid:border-destructive aria-invalid:ring-destructive/20",
        className
      )}
      {...props}
    />
  )
}

export { Input }
