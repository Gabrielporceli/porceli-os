import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Pill de situação com a miniatura da logo. Fica parada (dá para ler) e a fita dá UMA
 * volta quando o texto muda ou quando o mouse entra no card (`data-pill-area`).
 */
const TOM = {
  roxo: "lqg-lens--primary",
  cinza: "!bg-white/10",
  vermelho: "lqg-lens--danger",
};
const TEMPO: KeyframeAnimationOptions = { duration: 1100, easing: "cubic-bezier(.62,.04,.2,1)", fill: "forwards" };

const Peca = ({ texto, className }: { texto: string; className?: string }) => (
  <span className={cn("flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3", className)}>
    <img src="/logo.png" alt="" draggable={false} className="h-3.5 w-auto max-w-none shrink-0" />
    {texto}
  </span>
);

interface PillMarcaProps {
  children: string;
  tom?: keyof typeof TOM;
  className?: string;
}

export function PillMarca({ children: texto, tom = "roxo", className }: PillMarcaProps) {
  const caixa = useRef<HTMLSpanElement>(null);
  const fita = useRef<HTMLSpanElement>(null);
  const girando = useRef(false);
  const [par, setPar] = useState([texto, texto]);
  const [volta, setVolta] = useState(0);

  // Texto novo entra como a próxima peça e puxa a volta.
  useEffect(() => {
    if (par[0] === texto || girando.current) return;
    setPar([par[0], texto]);
    setVolta((v) => v + 1);
  }, [texto, par]);

  useEffect(() => {
    const area = caixa.current?.closest("[data-pill-area]");
    const girar = () => !girando.current && setVolta((v) => v + 1);
    area?.addEventListener("pointerenter", girar);
    return () => area?.removeEventListener("pointerenter", girar);
  }, []);

  useLayoutEffect(() => {
    const c = caixa.current;
    const f = fita.current;
    if (!volta || !c || !f) return;
    const fim = () => {
      girando.current = false;
      setPar((p) => [p[1], p[1]]);
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return fim();
    girando.current = true;
    const [a, b] = [...f.children].map((e) => (e as HTMLElement).offsetWidth);
    const anima = [
      f.animate([{ transform: "none" }, { transform: `translateX(${-a}px)` }], TEMPO),
      c.animate([{ width: `${a}px` }, { width: `${b}px` }], TEMPO),
    ];
    anima[0].onfinish = () => {
      fim();
      requestAnimationFrame(() => anima.forEach((x) => x.cancel()));
    };
    return () => {
      anima.forEach((x) => x.cancel());
      girando.current = false;
    };
  }, [volta]);

  return (
    <span className={cn("relative isolate inline-flex h-7 shrink-0 items-center overflow-hidden rounded-full align-middle text-xs font-semibold leading-none text-white", className)}>
      <span aria-hidden className={cn("lqg-lens absolute inset-0 -z-10 rounded-full", TOM[tom])} />
      <span className="sr-only">{texto}</span>
      <span ref={caixa} aria-hidden className="block">
        <span ref={fita} className="relative flex w-max">
          <Peca texto={par[0]} />
          <Peca texto={par[1]} className="absolute left-full top-0 h-full w-max" />
        </span>
      </span>
      {/* As pontas desfocam a letra que entra e sai, como a borda de uma lente. */}
      <span aria-hidden className="pill-marca-ponta left-0" />
      <span aria-hidden className="pill-marca-ponta right-0 -scale-x-100" />
    </span>
  );
}
