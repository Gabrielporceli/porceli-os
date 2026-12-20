import * as React from "react";
import { CampoVivo } from "./campo-vivo";
import { lerp, saturate, stepSpring, type Spring } from "./vidro/physics";

/*
  Abertura dos menus (Select, DropdownMenu e Popover) com o movimento do Dropdown da
  Liquid Glass (github.com/bilalgursen/liquid-glass, MIT): O PRÓPRIO BOTÃO VIRA O MENU.
  O clique joga o botão para baixo; em seguida ele cresce em volta do próprio lugar,
  passa um pouco acima e desce macio até assentar, com o conteúdo entrando em foco.
  Fechar é o menu voltando a ser botão, sem quique. Os números são os da lib (MORPH).

  <MenuFluido /> vai como primeiro filho do Content do Radix. Enquanto anima, um corpo
  desenha o fundo com a cor e os cantos que o menu já tem; parado, fica o menu de sempre.
  O Radix desmonta o menu na hora ao fechar (foco e cliques não esperam): quem faz a
  volta é uma cópia sem interação.
*/
const MORPH = {
  abre: { omega: 30, zeta: 1 },
  cruza: { omega: 16, zeta: 0.58 },
  calma: { omega: 12, zeta: 1 },
  desce: { omega: 9, zeta: 1 },
  fecha: { omega: 14, zeta: 1 },
  /** Segundos depois do clique: o menu sai do botão; o menu começa a descer. */
  esperaAbrir: 0.1,
  esperaDescer: 0.2,
  /** Quanto o menu passa acima do lugar dele (px). */
  sobe: 60,
  desfoque: 5.5,
  someAoFechar: 0.12,
};
/** Texto esticado até este tanto (×) não parece esticado. */
const ESTICA = 1.06;
const MARGEM_TELA = 12;

type Estado = { abre: Spring; cruza: Spring; calma: Spring; desce: Spring };
const repouso = (x: number): Estado => ({ abre: { x, v: 0 }, cruza: { x, v: 0 }, calma: { x, v: 0 }, desce: { x, v: 0 } });

const suave = (a: number, b: number, v: number) => {
  const t = saturate((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const entre = (a: number, b: number, v: number) => Math.min(b, Math.max(a, v));

/** Cópias ainda voltando a ser botão: reabrir no meio continua de onde está. */
const voltando = new WeakMap<Element, { estado: Estado; parar: () => void }>();

/** Quanto uma caixa centrada precisa encolher para caber no corpo arredondado. */
function caber(w: number, h: number, hx: number, hy: number, r: number) {
  const dentro = (k: number) => w * k <= hx && h * k <= hy && Math.hypot(Math.max(w * k - (hx - r), 0), Math.max(h * k - (hy - r), 0)) <= r;
  if (dentro(1)) return 1;
  let [a, b] = [0, 1];
  for (let i = 0; i < 9; i++) {
    const k = (a + b) / 2;
    if (dentro(k)) a = k;
    else b = k;
  }
  return Math.max(a, 0.05);
}

/** O menu fica em volta do botão, centrado nele, sem sair da tela. O Radix o põe ao lado: esta é a diferença. */
function desvio(caixa: DOMRect, botao: DOMRect) {
  const topo = botao.top + botao.height / 2 - caixa.height / 2;
  return entre(MARGEM_TELA, Math.max(innerHeight - MARGEM_TELA - caixa.height, MARGEM_TELA), topo) - caixa.top;
}

const DO_MENU = ["background", "border-color", "box-shadow", "backdrop-filter"];
const DO_QUADRO = ["clip-path", "opacity", "scale", "filter", "transform-origin", "will-change"];

function criarCorpo(menu: HTMLElement, caixa: HTMLElement) {
  const e = getComputedStyle(menu);
  const raio = parseFloat(e.borderTopLeftRadius) || 16;
  const corpo = document.createElement("div");
  corpo.setAttribute("aria-hidden", "true");
  corpo.setAttribute("data-corpo", "");
  corpo.style.cssText = `position:absolute;left:0;top:0;box-sizing:border-box;pointer-events:none;z-index:-1;background:${e.backgroundColor};border:${e.borderTopWidth} solid ${e.borderTopColor}`;
  // A cor e a luz do botão, que dão lugar às do menu.
  const luz = document.createElement("div");
  luz.style.cssText = "position:absolute;inset:-1px;border-radius:inherit;background:rgba(255,255,255,.11)";
  corpo.append(luz);
  caixa.prepend(corpo);
  for (const p of DO_MENU) menu.style.setProperty(p, p === "background" || p === "border-color" ? "transparent" : "none", "important");
  menu.style.transformOrigin = "50% 50%";
  menu.style.willChange = "scale, translate, filter";

  return {
    tirar() {
      corpo.remove();
      for (const p of [...DO_MENU, ...DO_QUADRO]) menu.style.removeProperty(p);
    },
    desenhar(b: DOMRect, s: Estado, conteudo: number) {
      const o = caixa.getBoundingClientRect();
      const dy = desvio(o, b);
      const [cw, ch] = [o.width / 2, o.height / 2];
      const [bx, by] = [b.left + b.width / 2, b.top + b.height / 2];
      // O lado que cresce mais vai na frente; o outro segue numa mola com mais quique.
      const alto = Math.abs(ch * 2 - b.height) >= Math.abs(cw * 2 - b.width);
      const [vx, vy] = alto ? [s.cruza.x, s.abre.x] : [s.abre.x, s.cruza.x];
      const hx = Math.max(lerp(b.width / 2, cw, vx), 1);
      const hy = Math.max(lerp(b.height / 2, ch, vy), 1);
      const cx = lerp(bx, o.left + cw, vx);
      const t = saturate(s.abre.x);
      const sobe = Math.min(MORPH.sobe, Math.max(o.top + dy - 4, 0));
      const cy = lerp(by, o.top + dy + ch, vy) - sobe * (t - Math.min(s.desce.x, t));
      const calma = saturate(s.calma.x);
      // Sai com os cantos do botão, fica redondo no caminho e assenta nos cantos do menu.
      const redondo = lerp(raio, Math.min(hx, hy), suave(0, 0.12, calma) * 0.55);
      const r = Math.min(lerp(redondo, raio, suave(0.3, 1, calma)), hx, hy);

      const c = corpo.style;
      c.width = `${hx * 2}px`;
      c.height = `${hy * 2}px`;
      c.transform = `translate(${cx - hx - o.left}px, ${cy - hy - o.top}px)`;
      c.borderRadius = `${r}px`;
      const fora = suave(0, 48, 2 * Math.max(hx - b.width / 2, hy - b.height / 2));
      c.boxShadow = `0 14px 36px rgba(0,0,0,${(0.35 * fora).toFixed(3)})`;
      c.borderColor = fora < 0.02 ? "transparent" : e.borderTopColor;
      luz.style.opacity = (1 - suave(0, 0.5, calma)).toFixed(3);

      // O conteúdo acompanha o tamanho do corpo, recortado por ele, e entra em foco.
      const [fx, fy] = [hx / cw, hy / ch];
      const igual = Math.sqrt(fx * fy);
      const cabe = caber((cw - 3) * igual, (ch - 3) * igual, hx, hy, r);
      const kx = entre(0.1, 1.5, igual * entre(1 / ESTICA, ESTICA, fx / igual)) * cabe;
      const ky = entre(0.1, 1.5, igual * entre(1 / ESTICA, ESTICA, fy / igual)) * cabe;
      const m = menu.style;
      m.translate = `${(cx - o.left - cw).toFixed(2)}px ${(cy - o.top - ch).toFixed(2)}px`;
      m.scale = `${kx.toFixed(4)} ${ky.toFixed(4)}`;
      m.clipPath = `inset(${Math.max(ch - hy / ky, 0).toFixed(1)}px ${Math.max(cw - hx / kx, 0).toFixed(1)}px round ${(r / Math.min(kx, ky)).toFixed(1)}px)`;
      m.opacity = (suave(0, 0.75, calma) * conteudo).toFixed(3);
      const desfoque = MORPH.desfoque * (1 - suave(0, 1, calma));
      m.filter = desfoque > 0.6 ? `blur(${desfoque.toFixed(1)}px)` : "none";
    },
  };
}

function abrir(menu: HTMLElement, caixa: HTMLElement) {
  const botao = menu.id ? document.querySelector<HTMLElement>(`[aria-controls="${CSS.escape(menu.id)}"]`) : null;
  const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const vivo = botao && !calmo ? CampoVivo.de(botao) : null;
  let s = repouso(0);
  let corpo: ReturnType<typeof criarCorpo> | null = null;
  let quadro = 0;
  let antes = 0;
  let espera = 0;
  let pronto = false;
  menu.style.opacity = "0";
  // Só clicável quando já dá para ler: senão, soltar o mouse escolheria o que abriu embaixo dele.
  // (Por atributo, com a regra no index.css: o estilo pointer-events do menu é do Radix.)
  menu.setAttribute("data-abrindo", "");
  const liberar = () => menu.removeAttribute("data-abrindo");

  const assentar = () => {
    if (botao && pronto && !corpo) menu.style.translate = `0 ${desvio(caixa.getBoundingClientRect(), botao.getBoundingClientRect()).toFixed(2)}px`;
  };
  // Rolou ou mudou de tamanho: o Radix move a caixa e o menu continua em volta do botão.
  const olho = new MutationObserver(assentar);
  olho.observe(caixa, { attributes: true, attributeFilter: ["style"] });

  const passo = (agora: number) => {
    // O Radix deixa o menu fora da tela até saber onde ele vai.
    if (!pronto && caixa.style.transform.includes("-200%")) {
      quadro = requestAnimationFrame(passo);
      return;
    }
    if (!pronto) {
      pronto = true;
      if (!vivo || !botao) {
        menu.style.removeProperty("opacity");
        liberar();
        assentar();
        menu.animate([{ opacity: 0 }, {}], { duration: 160, easing: "ease-out" });
        return;
      }
      const volta = voltando.get(botao);
      if (volta) {
        s = volta.estado;
        volta.parar();
        espera = MORPH.esperaDescer;
      } else vivo.atirar();
      antes = agora - 16;
    }
    if (!vivo) return;
    const dt = Math.min(Math.max((agora - antes) / 1000, 0), 1 / 30);
    antes = agora;
    espera += dt;
    if (espera < MORPH.esperaAbrir) {
      quadro = requestAnimationFrame(passo);
      return;
    }
    if (!corpo) {
      corpo = criarCorpo(menu, caixa);
      vivo.cobrir(true);
    }
    const mexe = [
      stepSpring(s.abre, 1, MORPH.abre.omega, MORPH.abre.zeta, dt),
      stepSpring(s.cruza, 1, MORPH.cruza.omega, MORPH.cruza.zeta, dt),
      stepSpring(s.calma, 1, MORPH.calma.omega, MORPH.calma.zeta, dt),
      espera < MORPH.esperaDescer || stepSpring(s.desce, 1, MORPH.desce.omega, MORPH.desce.zeta, dt),
    ].some(Boolean);
    if (s.calma.x > 0.75) liberar();
    corpo.desenhar(vivo.rect(), s, 1);
    if (mexe) quadro = requestAnimationFrame(passo);
    else {
      corpo.tirar();
      corpo = null;
      assentar();
    }
  };
  quadro = requestAnimationFrame(passo);

  return () => {
    cancelAnimationFrame(quadro);
    olho.disconnect();
    // Fechou antes de sair do botão: não há o que desfazer.
    if (pronto && vivo && botao && s.abre.x > 0.02) fechar(menu, caixa, botao, vivo, s, corpo);
    else vivo?.cobrir(false);
  };
}

function fechar(menu: HTMLElement, caixa: HTMLElement, botao: HTMLElement, vivo: CampoVivo, s: Estado, corpoAberto: { tirar: () => void } | null) {
  const pai = caixa.parentElement;
  if (!pai) return vivo.cobrir(false);
  corpoAberto?.tirar();
  const rolagens = [...menu.querySelectorAll("*")].map((e, i) => [i, e.scrollTop] as const).filter(([, y]) => y > 0);
  const copia = caixa.cloneNode(true) as HTMLElement;
  copia.setAttribute("aria-hidden", "true");
  copia.setAttribute("inert", "");
  copia.style.pointerEvents = "none";
  copia.querySelectorAll("[id]").forEach((e) => e.removeAttribute("id"));
  const menuCopia = copia.querySelector<HTMLElement>(":scope > :not([data-corpo])")!;
  pai.append(copia);
  const dentro = menuCopia.querySelectorAll("*");
  for (const [i, y] of rolagens) if (dentro[i]) dentro[i].scrollTop = y;

  let vivoAinda = true;
  const parar = () => {
    if (!vivoAinda) return;
    vivoAinda = false;
    copia.remove();
    voltando.delete(botao);
  };
  // Se o menu continua na página, foi o React remontando, não um fechamento.
  queueMicrotask(() => { if (menu.isConnected) parar(); });

  voltando.get(botao)?.parar();
  voltando.set(botao, { estado: s, parar });
  const corpo = criarCorpo(menuCopia, copia);
  for (const m of Object.values(s)) m.v = 0;
  let passou = 0;
  let antes = performance.now();
  const passo = (agora: number) => {
    if (!vivoAinda) return;
    // O botão sumiu junto (fechou o modal, trocou de tela): a cópia não fica para trás.
    if (!botao.isConnected || !botao.getBoundingClientRect().width) {
      vivo.cobrir(false);
      return parar();
    }
    const dt = Math.min(Math.max((agora - antes) / 1000, 0), 1 / 30);
    antes = agora;
    passou += dt;
    for (const m of Object.values(s)) stepSpring(m, 0, MORPH.fecha.omega, MORPH.fecha.zeta, dt);
    if (Math.max(s.abre.x, s.cruza.x) < 0.008) {
      parar();
      return vivo.receber();
    }
    corpo.desenhar(vivo.rect(), s, 1 - saturate(passou / MORPH.someAoFechar));
    requestAnimationFrame(passo);
  };
  corpo.desenhar(vivo.rect(), s, 1);
  requestAnimationFrame(passo);
}

/** Primeiro filho do Content do Radix. Não desenha nada sozinho. */
export function MenuFluido() {
  const ref = React.useRef<HTMLSpanElement>(null);
  React.useLayoutEffect(() => {
    const caixa = ref.current?.closest<HTMLElement>("[data-radix-popper-content-wrapper]");
    const menu = caixa?.firstElementChild as HTMLElement | null | undefined;
    if (!caixa || !menu) return;
    return abrir(menu, caixa);
  }, []);
  return <span ref={ref} hidden data-menu-fluido="" />;
}
