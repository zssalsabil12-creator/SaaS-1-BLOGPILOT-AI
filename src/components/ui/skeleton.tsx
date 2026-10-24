import { cn } from "@/lib/utils"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden
      className={cn("bp-shimmer rounded-[inherit] rounded-md", className)}
      {...props}
    />
  )
}

export { Skeleton }
