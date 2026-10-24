import * as React from "react"

import { cn } from "@/lib/utils"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "placeholder:text-muted-foreground flex field-sizing-content min-h-20 w-full rounded-[6px] border border-border/90 bg-card px-4 py-3 text-base text-foreground shadow-sm transition-[border-color,box-shadow,background-color] duration-200 ease-[cubic-bezier(.22,1,.36,1)] outline-none md:text-sm dark:bg-card/60",
        "hover:border-brand/25 focus-visible:border-brand/60 focus-visible:bg-[#FFFFFF] focus-visible:ring-brand/15 focus-visible:ring-[3px] focus-visible:ring-offset-0 dark:focus-visible:bg-card/80",
        "aria-invalid:border-destructive aria-invalid:ring-destructive/20 disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
