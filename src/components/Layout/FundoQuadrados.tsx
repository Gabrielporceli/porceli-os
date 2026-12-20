import { useEffect, useRef } from "react";
import { appBackgroundStyle } from "@/lib/appBackground";
import { corDoComponente } from "@/lib/corDoComponente";

/**
 * Wallpaper do OS com os quadrados do site por cima: linhas a cada 64px que
 * acendem em volta do componente CLICÁVEL sob o mouse, na cor dele (branco
 * quando ele não tem cor) (no site é a
 * `.cta-grade-branca`).
 *
 * A luz é uma janela redonda que desliza até o componente; a grade roxa
 * dentro dela anda o mesmo tanto ao contrário, por isso as linhas ficam
 * paradas e casadas com as brancas. Só transform e opacity mudam — nada é
 * repintado. Sem mix-blend-mode, pelo motivo contado em lib/appBackground.ts.
 */
const RAIO = 600;

const CLICAVEIS =
  'button, a[href], select, label[for], [role="button"], [role="switch"], [role="tab"], [role="checkbox"], [role="radio"], [role="combobox"], [role="menuitem"]';

/** O clicável sob o mouse. Card com onClick não tem role: vale o cursor de
 *  mãozinha, que é herdado — por isso sobe até quem o definiu. */
function clicavel(alvo: EventTarget | null): Element | null {
  if (!(alvo instanceof Element)) return null;
  let el = alvo.closest(CLICAVEIS);
  if (!el && getComputedStyle(alvo).cursor === "pointer") {
    el = alvo;
    while (el.parentElement && getComputedStyle(el.parentElement).cursor === "pointer") el = el.parentElement;
  }
  return el && !el.matches(':disabled, [aria-disabled="true"]') ? el : null;
}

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

    const pintar = (alvo: Element) => {
      const cor = corDoComponente(alvo);
      l.style.setProperty("--luz", cor ?? "rgba(255, 255, 255, 0.3)");
    };

    const acender = (alvo: Element) => {
      const r = alvo.getBoundingClientRect();
      const x = Math.round(Math.min(Math.max(r.left + r.width / 2, 0), window.innerWidth));
      const y = Math.round(Math.min(Math.max(r.top + r.height / 2, 0), window.innerHeight));
      // Apagada de todo, nasce já no lugar; acesa, desliza até ele.
      if (!acesa && Number(getComputedStyle(l).opacity) < 0.02) {
        l.dataset.parada = "";
        mover(x, y);
        pintar(alvo);
        void l.offsetWidth;
        delete l.dataset.parada;
      } else {
        pintar(alvo);
        mover(x, y);
      }
      // Relê no fim do hover: há botão que só ganha cor com o mouse em cima.
      window.setTimeout(() => alvo === atual && alvo.isConnected && pintar(alvo), 300);
      acesa = true;
      l.dataset.acesa = "";
    };

    const apagar = () => {
      acesa = false;
      delete l.dataset.acesa;
    };

    const sobre = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const alvo = clicavel(e.target);
      // Janelas e menus abrem fora do app: lá o fundo está desfocado.
      const novo = alvo && app.contains(alvo) ? alvo : null;
      if (novo === atual) return;
      atual = novo;
      clearTimeout(espera);
      // A folga evita piscar quando o mouse só atravessa a tela.
      espera = window.setTimeout(() => (novo?.isConnected ? acender(novo) : apagar()), novo ? 60 : 120);
    };
    // O clique pode trocar a cor (ligar um interruptor, escolher uma aba).
    const clicou = () => {
      const alvo = atual;
      window.setTimeout(() => alvo && alvo === atual && alvo.isConnected && pintar(alvo), 350);
    };
    const saiu = () => {
      atual = null;
      clearTimeout(espera);
      apagar();
    };

    document.addEventListener("pointerover", sobre, { passive: true });
    document.addEventListener("click", clicou);
    document.documentElement.addEventListener("pointerleave", saiu);
    return () => {
      clearTimeout(espera);
      document.removeEventListener("pointerover", sobre);
      document.removeEventListener("click", clicou);
      document.documentElement.removeEventListener("pointerleave", saiu);
    };
  }, []);

  return (
    <div ref={raiz} className="fundo-quadrados" aria-hidden="true">
      <div className="absolute inset-0" style={appBackgroundStyle} />
      <div className="fundo-linhas" />
      <div ref={luz} className="fundo-luz" style={{ width: RAIO * 2, height: RAIO * 2, left: -RAIO, top: -RAIO }}>
        <div ref={grade} className="fundo-luz-grade" style={{ left: RAIO, top: RAIO }} />
      </div>
    </div>
  );
}
