import * as React from "react";
import { cn } from "@/lib/utils";
import { roundRect, scaleOptics } from "./vidro/draw";
import { PRESS, pressedLens, saturate, sliderOptics, stepSpring, type Spring } from "./vidro/physics";
import { useGlassCanvas } from "./vidro/useGlassCanvas";

/*
  Caixinha de marcar em vidro (desenho da Liquid Glass): caixa rebaixada, uma
  tampa de vidro por cima que incha no clique, e o ✓ que se desenha ao marcar.

  É SÓ O DESENHO. Quem clica é o botão ou label em volta: o `Checkbox` (ui/checkbox)
  ou a linha inteira de um checklist. O vidro responde ao clique de qualquer um deles.
*/
const CAIXA = 100;
const MARGEM = { x: 40, top: 40, bottom: 120 };
const TAMPA = 1.2;
const INCHA = 1.18;

export function MarcaVidro({ marcada, tamanho = 20, className }: { marcada: boolean; tamanho?: number; className?: string }) {
  const raiz = React.useRef<HTMLSpanElement>(null);
  const apertada = React.useRef(false);
  const sim = React.useRef({ fill: { x: marcada ? 1 : 0, v: 0 } as Spring, press: { x: 0, v: 0 } as Spring });
  const u = tamanho / CAIXA;
  const tela = { width: (CAIXA + MARGEM.x * 2) * u, height: (CAIXA + MARGEM.top + MARGEM.bottom) * u };

  const { canvasRef, invalidate, pronto } = useGlassCanvas({
    ...tela,
    unit: u,
    // Sem luz seguindo o cursor: uma lista pode ter dezenas destas na tela.
    cursorLight: false,
    step(dt, reduzido) {
      const s = sim.current;
      if (reduzido) {
        s.fill = { x: marcada ? 1 : 0, v: 0 };
        s.press = { x: 0, v: 0 };
        return false;
      }
      const a = stepSpring(s.fill, marcada ? 1 : 0, 18, 1, dt);
      const b = stepSpring(s.press, apertada.current ? 1 : 0, PRESS.omega, PRESS.zeta, dt);
      return a || b;
    },
    draw(bg, _fg, tokens) {
      const s = sim.current;
      const x = MARGEM.x * u, y = MARGEM.top * u, r = tamanho * 0.3;
      const p = saturate(s.fill.x);
      roundRect(bg, x, y, tamanho, tamanho, r);
      bg.fillStyle = tokens.well;
      bg.fill();
      // Contorno da caixa vazia: sem ele a desmarcada some no card escuro. No clique
      // ele apaga, senão dobra com a borda do vidro que incha.
      bg.strokeStyle = `rgba(255, 255, 255, ${0.42 * (1 - p) * (1 - 0.9 * saturate(s.press.x))})`;
      bg.lineWidth = Math.max(1, tamanho * 0.06);
      bg.stroke();
      if (p > 0) {
        bg.save();
        bg.globalAlpha = p;
        roundRect(bg, x, y, tamanho, tamanho, r);
        bg.fillStyle = tokens.accent;
        bg.fill();
        if (p > 0.02) {
          const pts = [[-0.27, 0.02], [-0.08, 0.2], [0.29, -0.2]].map(([a, b]) => [x + tamanho / 2 + a * tamanho, y + tamanho / 2 + b * tamanho]);
          const traco = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) + Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1]);
          bg.strokeStyle = "#ffffff";
          bg.lineWidth = tamanho * 0.13;
          bg.lineCap = bg.lineJoin = "round";
          bg.setLineDash([traco, traco]);
          bg.lineDashOffset = traco * (1 - p);
          bg.beginPath();
          pts.forEach(([a, b], i) => (i ? bg.lineTo(a, b) : bg.moveTo(a, b)));
          bg.stroke();
        }
        bg.restore();
      }
      const raio = 30;
      const escala = scaleOptics(sliderOptics, (CAIXA * TAMPA * INCHA) / 120);
      const lente = pressedLens(
        s.press.x,
        { w: CAIXA * TAMPA, h: CAIXA * TAMPA },
        { w: CAIXA * TAMPA * INCHA, h: CAIXA * TAMPA * INCHA },
        0,
        { ...escala, restRefraction: escala.refraction * 0.55, cornerRadius: raio * TAMPA * INCHA },
      );
      lente.radius = raio * (lente.hy / (CAIXA / 2));
      return { ...lente, x: MARGEM.x + CAIXA / 2, y: MARGEM.top + CAIXA / 2, stretchX: 1, stretchY: 1, shiftX: 0 };
    },
  });

  React.useEffect(() => {
    const alvo = raiz.current?.closest<HTMLElement>("button, label, [data-marca]");
    if (!alvo) return;
    const muda = (v: boolean) => () => {
      if (apertada.current === v) return;
      apertada.current = v;
      invalidate();
    };
    const desce = muda(true), sobe = muda(false);
    alvo.addEventListener("pointerdown", desce);
    const fim = ["pointerup", "pointerleave", "pointercancel"] as const;
    fim.forEach((e) => alvo.addEventListener(e, sobe));
    return () => {
      alvo.removeEventListener("pointerdown", desce);
      fim.forEach((e) => alvo.removeEventListener(e, sobe));
    };
  }, [invalidate]);

  return (
    <span ref={raiz} aria-hidden data-theme="dark" className={cn("relative block shrink-0", className)} style={{ width: tamanho, height: tamanho }}>
      {!pronto && (
        <span className={cn("absolute inset-0 flex items-center justify-center rounded-[30%] transition-colors", marcada ? "bg-[#6829c0]" : "bg-white/10 ring-1 ring-inset ring-white/40")}>
          {marcada && (
            <svg viewBox="0 0 20 20" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="h-full w-full"><path d="m4.6 10.4 3.8 3.6 7.4-8" /></svg>
          )}
        </span>
      )}
      <canvas ref={canvasRef} className="pointer-events-none absolute max-w-none" style={{ left: -MARGEM.x * u, top: -MARGEM.top * u, ...tela }} />
    </span>
  );
}
