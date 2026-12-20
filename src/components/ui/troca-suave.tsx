import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

const CURVA = [0.22, 1, 0.36, 1] as const;

/** Texto que muda sem corte seco: o antigo sobe e desfoca, o novo entra no lugar. */
export function TrocaTexto({ children, className }: { children: string; className?: string }) {
  const parado = useReducedMotion();
  const fora = (y: number) => (parado ? { opacity: 0 } : { opacity: 0, y, filter: "blur(5px)" });
  return (
    <span className={cn("grid min-w-0", className)}>
      <AnimatePresence initial={false}>
        <motion.span
          key={children}
          className="col-start-1 row-start-1 min-w-0"
          initial={fora(8)}
          animate={parado ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={fora(-8)}
          transition={{ duration: 0.38, ease: CURVA }}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/**
 * Bloco que abre e fecha empurrando o resto aos poucos.
 * `margem`: margem de cima [fechado, aberto] em px, para o espaço entre os campos
 * também fechar (pai com gap-4: [-16, 0]; pai com space-y-3: [0, 12]).
 */
export function Recolhe({ aberto, margem, children }: { aberto: boolean; margem: [number, number]; children: React.ReactNode }) {
  const parado = useReducedMotion();
  const fechado = { height: 0, opacity: 0, marginTop: margem[0], ...(parado ? {} : { filter: "blur(5px)" }) };
  return (
    <AnimatePresence initial={false}>
      {aberto && (
        <motion.div
          className="shrink-0 overflow-hidden"
          initial={fechado}
          animate={{ height: "auto", opacity: 1, marginTop: margem[1], ...(parado ? {} : { filter: "blur(0px)" }) }}
          exit={fechado}
          transition={{ duration: parado ? 0 : 0.42, ease: CURVA }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
