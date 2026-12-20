import { Toaster as Sonner, toast } from "sonner"
import { Check, Info, TriangleAlert, X } from "lucide-react"
import { useIsMobile } from "@/hooks/use-mobile"

type ToasterProps = React.ComponentProps<typeof Sonner>

const selo = (cor: string, icone: React.ReactNode) => (
  <span className={`flex h-6 w-6 items-center justify-center rounded-full ${cor}`}>{icone}</span>
)

// O material do aviso (vidro, texto, sombra) mora em index.css, em "Avisos".
const ICONES = {
  success: selo("bg-[#6829C0]", <Check size={14} />),
  error: selo("bg-red-600", <X size={14} />),
  warning: selo("bg-white/10", <TriangleAlert size={14} />),
  info: selo("bg-white/10", <Info size={14} />),
}

const Toaster = (props: ToasterProps) => {
  // Abaixo de 768px a MobileBottomNav ocupa a faixa de baixo da tela — e o
  // CSS do sonner TRAVA toasts com y-position "bottom" a 20px da borda
  // inferior via media query (max-width: 600px), ignorando a prop `offset`
  // nesse breakpoint. Em vez de brigar com o CSS interno da lib, joga o
  // toast pro topo só no mobile; no desktop mantém o padrão (bottom-right).
  const isMobile = useIsMobile()

  return (
    <Sonner
      theme="dark"
      position={isMobile ? "top-center" : "bottom-right"}
      className="toaster"
      icons={ICONES}
      {...props}
    />
  )
}

export { Toaster, toast }
