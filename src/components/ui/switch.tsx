"use client"

import * as React from "react"
import * as SwitchPrimitive from "@radix-ui/react-switch"

import { cn } from "@/lib/utils"

function Switch({
  className,
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "peer data-[state=checked]:bg-[linear-gradient(180deg,#1D4B37,#111614)] data-[state=unchecked]:bg-[#E2E3DE] dark:data-[state=unchecked]:bg-white/15 inline-flex h-7 w-11 shrink-0 items-center rounded-full border border-transparent px-[3px] shadow-[inset_0_1px_2px_rgb(18_51_62/0.18)] transition-colors duration-200 ease-[cubic-bezier(.22,1,.36,1)] outline-none focus-visible:ring-[#1D4B37]/30 focus-visible:ring-[3px] focus-visible:ring-offset-0 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:shadow-[0_6px_16px_-8px_rgb(10_119_118/0.6)]",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          "bg-[#FFFFFF] dark:data-[state=unchecked]:bg-white/85 dark:data-[state=checked]:bg-[#FFFFFF] pointer-events-none block size-5 rounded-full shadow-[0_2px_6px_rgb(18_51_62/0.3)] ring-0 transition-transform duration-200 ease-[cubic-bezier(.2,.9,.25,1)] data-[state=checked]:translate-x-[18px] data-[state=unchecked]:translate-x-0"
        )}
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
