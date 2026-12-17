import * as React from "react"
import * as TooltipPrimitive from "@radix-ui/react-tooltip"

import { cn } from "@/lib/utils"

const TooltipProvider = TooltipPrimitive.Provider

const Tooltip = TooltipPrimitive.Root

const TooltipTrigger = TooltipPrimitive.Trigger

/**
 * Style unifié et net (sans zoom subpixel ni double style) pour les tooltips
 * de la barre latérale compressée et des contrôles d'interface.
 */
const SIDEBAR_TOOLTIP_CLASS =
  "rounded-xl border border-background/15 bg-foreground px-3 py-1.5 text-[12px] font-medium leading-snug tracking-[-0.005em] text-background shadow-[0_10px_24px_-8px_rgba(0,0,0,0.34)] antialiased"

const TooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 6, ...props }, ref) => (
  <TooltipPrimitive.Portal>
    <TooltipPrimitive.Content
      ref={ref}
      sideOffset={sideOffset}
      className={cn(
        "z-[90] overflow-hidden rounded-lg border bg-popover px-3 py-1.5 text-[12px] font-medium text-popover-foreground shadow-md antialiased animate-in fade-in-0 duration-150 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:duration-100",
        className
      )}
      {...props}
    />
  </TooltipPrimitive.Portal>
))
TooltipContent.displayName = TooltipPrimitive.Content.displayName

export {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
  SIDEBAR_TOOLTIP_CLASS,
}
