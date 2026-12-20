import { useCallback, useEffect, useRef, type HTMLAttributes } from "react";
import { useEsmaecer } from "@/components/ui/esmaecer";
import { cn } from "@/lib/utils";

interface Props extends HTMLAttributes<HTMLDivElement> {
  droppableRef: (el: HTMLElement | null) => void;
  quantidade: number;
  arrastando: boolean;
}

/**
 * Lista de leads da coluna: rola por dentro, sem barra à vista, e esmaece a
 * ponta que ainda tem card. Durante o arraste a máscara sai, porque ela cortaria
 * o card que está voando por cima das outras colunas.
 */
export function ListaDaEtapa({ droppableRef, quantidade, arrastando, className, ...props }: Props) {
  const el = useRef<HTMLDivElement | null>(null);
  const esmaecer = useEsmaecer();
  const ref = useCallback(
    (no: HTMLDivElement | null) => {
      el.current = no;
      droppableRef(no);
      esmaecer(no);
    },
    [droppableRef, esmaecer],
  );
  // Entrou ou saiu card: a altura da lista não muda, só a do conteúdo.
  useEffect(() => {
    el.current?.dispatchEvent(new Event("scroll"));
  }, [quantidade]);

  return (
    <div
      ref={ref}
      data-lista-etapa=""
      className={cn("relative scrollbar-hide min-h-0 flex-1 overflow-y-auto overscroll-contain", !arrastando && "esmaecer", className)}
      {...props}
    />
  );
}
