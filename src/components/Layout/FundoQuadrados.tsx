import { useEffect, useRef } from "react";

/**
 * Fundo do site porcelicompany.com.br, em cinza: quadrados de 64px que
 * acendem em roxo em volta do que está sob o mouse (no site é a
 * `.cta-grade-branca`).
 *
 * A luz é uma janela redonda que desliza até o componente; a grade roxa
 * dentro dela anda o mesmo tanto ao contrário, por isso as linhas ficam
 * paradas e casadas com as brancas. Só transform e opacity mudam — nada é
 * repintado. Sem mix-blend-mode, pelo motivo contado em lib/appBackground.ts.
 */
const RAIO = 600;

const ALVOS =
  'button, a[href], input, textarea, [role="button"], [role="switch"], [role="tab"], [role="checkbox"], [role="combobox"], .liquid-glass, .surface-flat, .surface-accent, .surface-light, .dc-single';

export function FundoQuadrados() {
  const raiz = useRef<HTMLDivElement>(null);
  const luz = useRef<HTMLDivElement>(null);
  const grade = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const l = luz.current;
    const g = grade.current;
    const app = raiz.current?.parentElement;
    if (!l || !g || !app || !window.matchMedia("(hover: hover)").matches) return;

    let atual: Element | null = null;
    let espera = 0;
    let acesa = false;

    const mover = (x: number, y: number) => {
      l.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      g.style.transform = `translate3d(${-x}px, ${-y}px, 0)`;
    };

    const acender = (alvo: Element) => {
      const r = alvo.getBoundingClientRect();
      const x = Math.round(Math.min(Math.max(r.left + r.width / 2, 0), window.innerWidth));
      const y = Math.round(Math.min(Math.max(r.top + r.height / 2, 0), window.innerHeight));
      // Apagada de todo, nasce já no lugar; acesa, desliza até ele.
      if (!acesa && Number(getComputedStyle(l).opacity) < 0.02) {
        l.dataset.parada = "";
        mover(x, y);
        void l.offsetWidth;
        delete l.dataset.parada;
      } else {
        mover(x, y);
      }
      acesa = true;
      l.dataset.acesa = "";
    };

    const apagar = () => {
      acesa = false;
      delete l.dataset.acesa;
    };

    const sobre = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const alvo = e.target instanceof Element ? e.target.closest(ALVOS) : null;
      // Janelas e menus abrem fora do app: lá o fundo está desfocado.
      const novo = alvo && app.contains(alvo) ? alvo : null;
      if (novo === atual) return;
      atual = novo;
      clearTimeout(espera);
      // A folga evita piscar quando o mouse só atravessa a tela.
      espera = window.setTimeout(() => (novo?.isConnected ? acender(novo) : apagar()), novo ? 60 : 120);
    };
    const saiu = () => {
      atual = null;
      clearTimeout(espera);
      apagar();
    };

    document.addEventListener("pointerover", sobre, { passive: true });
    document.documentElement.addEventListener("pointerleave", saiu);
    return () => {
      clearTimeout(espera);
      document.removeEventListener("pointerover", sobre);
      document.documentElement.removeEventListener("pointerleave", saiu);
    };
  }, []);

  return (
    <div ref={raiz} className="fundo-quadrados" aria-hidden="true">
      <div ref={luz} className="fundo-luz" style={{ width: RAIO * 2, height: RAIO * 2, left: -RAIO, top: -RAIO }}>
        <div ref={grade} className="fundo-luz-grade" style={{ left: RAIO, top: RAIO }} />
      </div>
    </div>
  );
}
