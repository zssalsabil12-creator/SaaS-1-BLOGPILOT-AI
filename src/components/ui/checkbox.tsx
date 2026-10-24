"use client"

import * as React from "react"
import * as CheckboxPrimitive from "@radix-ui/react-checkbox"
import { CheckIcon } from "lucide-react"

import { cn } from "@/lib/utils"

function Checkbox({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "peer border-[#E5C99A] hover:border-[#1D4B37]/60 data-[state=checked]:bg-[linear-gradient(180deg,#1D4B37,#111614)] data-[state=checked]:text-[#FFFFFF] data-[state=checked]:border-transparent data-[state=checked]:shadow-[0_6px_14px_-8px_rgb(10_119_118/0.6)] focus-visible:ring-[#1D4B37]/30 focus-visible:ring-[3px] focus-visible:ring-offset-0 aria-invalid:ring-destructive/20 aria-invalid:border-destructive size-5 shrink-0 rounded-[6px] border-[1.5px] bg-card shadow-xs transition-[background-color,border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(.22,1,.36,1)] outline-none active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30",
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="flex items-center justify-center text-current motion-reduce:animate-none data-[state=checked]:animate-[bp-check-pop_220ms_cubic-bezier(.2,.9,.25,1)]"
      >
        <CheckIcon className="size-3.5" strokeWidth={3} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
