import * as React from "react"
import * as CheckboxPrimitive from "@radix-ui/react-checkbox"

import { cn } from "@/lib/utils"
import { MarcaVidro } from "./marca-vidro"

/** Caixinha de marcar do sistema, em vidro. O desenho mora no MarcaVidro. */
const Checkbox = React.forwardRef<
  React.ElementRef<typeof CheckboxPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>
>(({ className, checked, defaultChecked, onCheckedChange, ...props }, ref) => {
  const [interno, setInterno] = React.useState(defaultChecked === true)
  const marcada = checked !== undefined ? checked === true : interno
  return (
    <CheckboxPrimitive.Root
      ref={ref}
      checked={marcada}
      onCheckedChange={(v) => {
        setInterno(v === true)
        onCheckedChange?.(v)
      }}
      className={cn(
        // O ::before aumenta a área de toque sem mexer no desenho.
        "peer relative h-[22px] w-[22px] shrink-0 rounded-[7px] before:absolute before:-inset-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    >
      <MarcaVidro marcada={marcada} tamanho={22} />
    </CheckboxPrimitive.Root>
  )
})
Checkbox.displayName = CheckboxPrimitive.Root.displayName

export { Checkbox }
