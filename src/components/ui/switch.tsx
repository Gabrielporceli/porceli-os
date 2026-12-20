import * as React from "react";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import { cn } from "@/lib/utils";
import { drawTrack, scaleOptics } from "./vidro/draw";
import { PRESS, pressedLens, saturate, sliderOptics, stepSpring, type Spring } from "./vidro/physics";
import { useGlassCanvas } from "./vidro/useGlassCanvas";

/*
  Interruptor em vidro — UM desenho só no sistema inteiro.

  Desenho e mola da Liquid Glass: trilho 64×28, pílula branca que vira uma gota
  de vidro enquanto atravessa. Dá para clicar, arrastar ou dar um peteleco.
  Ligado: roxo (`variant="destructive"` usa o vermelho). Desligado: cinza.
  Teclado, foco e formulário são do Radix.
*/

export interface SwitchProps
  extends Omit<React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>, "asChild"> {
  variant?: "primary" | "destructive" | null;
  /** Altura do trilho em px. Padrão 28; use 20 só dentro de pílula pequena. */
  altura?: number;
}

// Unidades do desenho: trilho de 60 de altura com pílula de 51 (proporção do iOS).
const TRILHO = { w: 137, h: 60 };
const PILULA = { w: 81, h: 51 };
const FOLGA = (TRILHO.h - PILULA.h) / 2;
const MARGEM = { x: 60, top: 50, bottom: 130 };
const CURSO = TRILHO.w - PILULA.w - FOLGA * 2;
const LENTE = 1.55;
/** Peteleco: soltou andando a pelo menos isso (px/ms), vai para o lado do movimento. */
const PETELECO = { vel: 0.11, janela: 80 };

const Switch = React.forwardRef<HTMLButtonElement, SwitchProps>(
  ({ className, variant, altura = 28, checked, defaultChecked, onCheckedChange, disabled, ...props }, ref) => {
    const [interno, setInterno] = React.useState(defaultChecked ?? false);
    const ligado = checked ?? interno;
    const mudar = (v: boolean) => {
      setInterno(v);
      onCheckedChange?.(v);
    };

    const u = altura / TRILHO.h;
    const w = TRILHO.w * u;
    const tela = { width: (TRILHO.w + MARGEM.x * 2) * u, height: (TRILHO.h + MARGEM.top + MARGEM.bottom) * u };
    const cor = variant === "destructive" ? "#d22d2d" : "#6829c0";

    const sim = React.useRef({ pos: { x: ligado ? 1 : 0, v: 0 } as Spring, press: { x: 0, v: 0 } as Spring, apertado: false, arrasto: null as number | null });
    const gesto = React.useRef<{ id: number; x0: number; pos0: number; andou: boolean; rastro: { x: number; t: number }[] } | null>(null);
    /** O clique que o navegador dispara logo depois de soltar já foi tratado pelo gesto. */
    const tratado = React.useRef(false);

    const { canvasRef, invalidate, pronto } = useGlassCanvas({
      ...tela,
      unit: u,
      cursorLight: true,
      step(dt, reduzido) {
        const s = sim.current;
        const alvo = s.arrasto ?? (ligado ? 1 : 0);
        if (reduzido) {
          s.pos = { x: alvo, v: 0 };
          s.press = { x: 0, v: 0 };
          return false;
        }
        const viajando = s.arrasto === null && Math.abs(s.pos.x - alvo) > 0.08;
        const a = s.arrasto !== null ? stepSpring(s.pos, alvo, 40, 1, dt) : stepSpring(s.pos, alvo, 15, 0.7, dt);
        const b = stepSpring(s.press, s.apertado || viajando ? 1 : 0, PRESS.omega, PRESS.zeta, dt);
        return a || b;
      },
      draw(bg, _fg, tokens) {
        const s = sim.current;
        drawTrack(bg, {
          x: MARGEM.x * u,
          y: (MARGEM.top + TRILHO.h / 2) * u,
          length: w,
          height: altura,
          fillEnd: (MARGEM.x + TRILHO.w) * u,
          track: tokens.track,
          accent: cor,
          fillOpacity: saturate(s.pos.x),
        });
        const o = { ...scaleOptics(sliderOptics, (PILULA.h * LENTE) / 120), refraction: 26, cornerRadius: 999 };
        return {
          ...pressedLens(s.press.x, PILULA, { w: PILULA.w * LENTE, h: PILULA.h * LENTE }, 1, o),
          x: MARGEM.x + FOLGA + PILULA.w / 2 + s.pos.x * CURSO,
          y: MARGEM.top + TRILHO.h / 2,
          stretchX: 1,
          stretchY: 1,
          shiftX: 0,
          frostCenter: "#ffffff",
          frostEdge: "#ebebeb",
        };
      },
    });

    const xDe = (e: React.PointerEvent<HTMLButtonElement>) => e.clientX - e.currentTarget.getBoundingClientRect().left;
    const aoApertar = (e: React.PointerEvent<HTMLButtonElement>) => {
      if (disabled || e.button !== 0 || gesto.current) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      sim.current.apertado = true;
      gesto.current = { id: e.pointerId, x0: xDe(e), pos0: ligado ? 1 : 0, andou: false, rastro: [{ x: xDe(e), t: e.timeStamp }] };
      invalidate();
    };
    const aoMover = (e: React.PointerEvent<HTMLButtonElement>) => {
      const g = gesto.current;
      if (!g || e.pointerId !== g.id) return;
      g.rastro.push({ x: xDe(e), t: e.timeStamp });
      while (g.rastro.length > 2 && e.timeStamp - g.rastro[0].t > PETELECO.janela) g.rastro.shift();
      const dx = xDe(e) - g.x0;
      if (!g.andou && Math.abs(dx) < 3) return;
      g.andou = true;
      sim.current.arrasto = saturate(g.pos0 + dx / (CURSO * u));
      invalidate();
    };
    const aoSoltar = (e: React.PointerEvent<HTMLButtonElement>) => {
      const g = gesto.current;
      if (!g || e.pointerId !== g.id) return;
      gesto.current = null;
      const s = sim.current;
      const onde = s.arrasto;
      s.apertado = false;
      s.arrasto = null;
      invalidate();
      // Parado, quem muda é o clique normal. Rolagem ou gesto do sistema: nada muda.
      if (!g.andou || e.type === "pointercancel") return;
      const dt = e.timeStamp - g.rastro[0].t;
      const vel = dt > 0 && dt <= PETELECO.janela * 2 ? (xDe(e) - g.rastro[0].x) / dt : 0;
      const proximo = Math.abs(vel) >= PETELECO.vel ? vel > 0 : (onde ?? 0) > 0.5;
      tratado.current = true;
      setTimeout(() => { tratado.current = false; }, 60);
      if (proximo !== ligado) mudar(proximo);
    };

    return (
      <SwitchPrimitive.Root
        ref={ref}
        {...props}
        checked={ligado}
        onCheckedChange={(v) => { if (!tratado.current) mudar(v); }}
        disabled={disabled}
        onPointerDown={aoApertar}
        onPointerMove={aoMover}
        onPointerUp={aoSoltar}
        onPointerCancel={aoSoltar}
        data-theme="dark"
        className={cn(
          // O ::before garante os 44px de área de toque sem empurrar o layout.
          "relative inline-block shrink-0 cursor-pointer touch-pan-y rounded-full align-middle before:absolute before:-inset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        style={{ width: w, height: altura, ...props.style }}
      >
        {!pronto && (
          <span aria-hidden className="absolute inset-0 rounded-full transition-colors" style={{ background: ligado ? cor : "#4a4849" }}>
            <span className="absolute rounded-full bg-white transition-all duration-300" style={{ width: PILULA.w * u, height: PILULA.h * u, top: FOLGA * u, left: (FOLGA + (ligado ? CURSO : 0)) * u }} />
          </span>
        )}
        <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute max-w-none" style={{ left: -MARGEM.x * u, top: -MARGEM.top * u, ...tela }} />
      </SwitchPrimitive.Root>
    );
  }
);
Switch.displayName = "Switch";

export { Switch };
