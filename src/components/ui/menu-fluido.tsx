import * as React from "react";
import { CampoVivo } from "./campo-vivo";
import { lerp, saturate, stepSpring, type Spring } from "./vidro/physics";

/*
  Abertura fluida dos menus (Select, DropdownMenu e Popover), com o movimento da
  Liquid Glass e o visual do OS: o menu escorre para fora do botão, fica preso por
  um pescoço que afina e rompe, e os itens entram um atrás do outro. Fechar é o
  mesmo caminho de volta, mais rápido.

  <MenuFluido /> vai como primeiro filho do Content do Radix. Enquanto anima, um
  SVG desenha o corpo do menu na cor e na borda que o próprio menu já tem; parado,
  o SVG sai e fica o menu de sempre. O Radix desmonta o menu na hora ao fechar
  (foco e cliques não esperam): quem faz a volta é uma cópia sem interação.
*/

const ABRE = { omega: 16, zeta: 0.74 };
const FECHA = { omega: 25, zeta: 1 };
/** Pescoço: solta quando o menu já saiu este tanto (0–1) e rompe abaixo deste resto. */
const SOLTA = 0.12;
const ROMPE = 0.3;
const PRENDE = { omega: 28, zeta: 1 };
const AFINA = { omega: 8.5, zeta: 1 };
/** Fila dos itens (ms). Do oitavo em diante entram juntos. */
const ITEM = { espera: 120, passo: 34, dura: 240, fila: 7 };

const SVG = "http://www.w3.org/2000/svg";
const suave = (a: number, b: number, v: number) => {
  const t = saturate((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Cópias ainda voltando para o botão: reabrir no meio continua de onde está. */
const voltando = new WeakMap<Element, { onde: () => number; parar: () => void }>();

/** O que entra em fila: opções, itens e separadores; num popover, os blocos dele. */
function pecasDe(menu: HTMLElement): HTMLElement[] {
  const lista = menu.querySelector<HTMLElement>("[data-radix-select-viewport]") ?? menu;
  return ([...lista.children] as HTMLElement[])
    .flatMap((f) => (f.getAttribute("role") === "group" ? ([...f.children] as HTMLElement[]) : [f]))
    .filter((f) => !f.hasAttribute("data-menu-fluido") && f.tagName !== "STYLE");
}

/** Desenha o corpo do menu saindo da borda do botão. */
function criarCorpo(menu: HTMLElement, caixa: HTMLElement) {
  const estilo = getComputedStyle(menu);
  const cor = estilo.backgroundColor;
  const borda = parseFloat(estilo.borderTopWidth) > 0 ? estilo.borderTopColor : "transparent";
  const raio = parseFloat(estilo.borderTopLeftRadius) || 16;

  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.style.cssText = "position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible;pointer-events:none;z-index:-1;filter:drop-shadow(0 10px 18px rgba(0,0,0,.32))";
  const recorte = document.createElementNS(SVG, "clipPath");
  const id = `fluido-${Math.random().toString(36).slice(2)}`;
  recorte.id = id;
  const janela = document.createElementNS(SVG, "rect");
  recorte.append(janela);
  const grupo = document.createElementNS(SVG, "g");
  grupo.setAttribute("clip-path", `url(#${id})`);
  // Contorno embaixo, cor por cima: onde pescoço e menu se juntam não sobra linha.
  const formas = [0, 1].map((camada) => {
    const p = document.createElementNS(SVG, "path");
    if (camada === 0) {
      p.setAttribute("stroke", borda);
      p.setAttribute("stroke-width", "2");
    }
    p.setAttribute("fill", cor);
    grupo.append(p);
    return p;
  });
  svg.append(recorte, grupo);
  caixa.prepend(svg);
  for (const [k, v] of [["background", "transparent"], ["border-color", "transparent"], ["box-shadow", "none"], ["backdrop-filter", "none"]])
    menu.style.setProperty(k, v, "important");

  return {
    raio,
    tirar() {
      svg.remove();
      for (const k of ["background", "border-color", "box-shadow", "backdrop-filter", "clip-path", "opacity"]) menu.style.removeProperty(k);
    },
    /** `aberto` 0–1 (pode passar um pouco) e `ponte` 0–1. */
    desenhar(botao: DOMRect, aberto: number, ponte: number) {
      const m = menu.getBoundingClientRect();
      const o = caixa.getBoundingClientRect();
      const paraCima = menu.dataset.side === "top";
      const d = paraCima ? -1 : 1;
      // Eixo vertical medido a partir da borda do botão, crescendo na direção do menu.
      const borda0 = paraCima ? botao.top : botao.bottom;
      const pertoFim = d * ((paraCima ? m.bottom : m.top) - borda0);
      const longeFim = d * ((paraCima ? m.top : m.bottom) - borda0);
      const t = saturate(aberto);
      const perto = lerp(-8, pertoFim - Math.min(pertoFim * 0.6, 8) * ponte, suave(0, 0.35, t));
      const longe = lerp(-2, longeFim, aberto);
      const meio = lerp(botao.left + botao.width / 2, m.left + m.width / 2, t);
      const meia = lerp(botao.width * 0.3, m.width / 2, Math.min(aberto, 1 + (aberto - 1) * 0.4));
      const alto = Math.max(longe - perto, 1);
      const r = Math.min(lerp(raio, raio * 1.6, ponte), meia, alto / 2);

      const X = (x: number) => (x - o.left).toFixed(2);
      const Y = (y: number) => (borda0 + d * y - o.top).toFixed(2);
      const P = (x: number, y: number) => `${X(x)} ${Y(y)}`;
      const [e, f] = [meio - meia, meio + meia];
      let forma =
        `M${P(e + r, perto)}L${P(f - r, perto)}Q${P(f, perto)} ${P(f, perto + r)}L${P(f, longe - r)}Q${P(f, longe)} ${P(f - r, longe)}` +
        `L${P(e + r, longe)}Q${P(e, longe)} ${P(e, longe - r)}L${P(e, perto + r)}Q${P(e, perto)} ${P(e + r, perto)}Z`;

      // Pescoço: preso ao botão em cima e ao menu embaixo, com cintura; rompido, vira duas gotas que recuam.
      const c = botao.left + botao.width / 2;
      if (perto > 0.5 && ponte > 0.01) {
        const pe = Math.min(botao.width * lerp(0.14, 0.34, ponte), 90);
        const base = Math.min(pe * 1.15, Math.max(meia - r, 4));
        const fundo = perto + 2;
        if (ponte > ROMPE) {
          const cintura = pe * 0.7 * saturate((ponte - ROMPE) / (1 - ROMPE)) + 0.8;
          const my = perto / 2;
          forma +=
            `M${P(c - pe, -1)}C${P(c - cintura, my * 0.35)} ${P(c - cintura, my * 0.6)} ${P(c - cintura, my)}` +
            `C${P(c - cintura, my * 1.4)} ${P(c - cintura, my * 1.65)} ${P(c - base, fundo)}L${P(c + base, fundo)}` +
            `C${P(c + cintura, my * 1.65)} ${P(c + cintura, my * 1.4)} ${P(c + cintura, my)}` +
            `C${P(c + cintura, my * 0.6)} ${P(c + cintura, my * 0.35)} ${P(c + pe, -1)}Z`;
        } else {
          const resto = ponte / ROMPE;
          const gota = (perto / 2) * resto;
          forma +=
            `M${P(c - pe * resto, -1)}Q${P(c - 1, 0)} ${P(c, gota)}Q${P(c + 1, 0)} ${P(c + pe * resto, -1)}Z` +
            `M${P(c - base * resto, fundo)}Q${P(c - 1, perto)} ${P(c, perto - gota)}Q${P(c + 1, perto)} ${P(c + base * resto, fundo)}Z`;
        }
      }
      for (const p of formas) p.setAttribute("d", forma);
      // Nada aparece por cima do botão: o menu nasce de trás dele.
      janela.setAttribute("x", "-2000");
      janela.setAttribute("width", "6000");
      janela.setAttribute("height", "4000");
      janela.setAttribute("y", String(borda0 - o.top - (paraCima ? 4000 : 0)));
      svg.style.opacity = String(suave(0, 0.08, t));

      // O conteúdo só aparece dentro do corpo.
      const topo = borda0 + d * (paraCima ? longe : perto) - m.top;
      const pe2 = m.bottom - (borda0 + d * (paraCima ? perto : longe));
      const lado = [e - m.left, m.right - f];
      menu.style.clipPath = `inset(${Math.max(topo, -2)}px ${Math.max(lado[1], -2)}px ${Math.max(pe2, -2)}px ${Math.max(lado[0], -2)}px round ${r}px)`;
    },
  };
}

/** A escolha nova chega ao botão vinda do menu. */
function trazerValor(botao: Element, d: number) {
  [...botao.children].find((f) => !f.hasAttribute("data-pele") && f.tagName !== "svg")?.animate(
    [{ opacity: 0, transform: `translateY(${9 * d}px)`, filter: "blur(5px)" }, { opacity: 1, transform: "none", filter: "blur(0px)" }],
    { duration: 320, easing: "cubic-bezier(.22,1,.36,1)" },
  );
}

function abrir(menu: HTMLElement, caixa: HTMLElement) {
  const botao = menu.id ? document.querySelector<HTMLElement>(`[aria-controls="${CSS.escape(menu.id)}"]`) : null;
  const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pos: Spring = { x: 0, v: 0 };
  const ponte: Spring = { x: 1, v: 0 };
  let corpo: ReturnType<typeof criarCorpo> | null = null;
  let quadro = 0;
  let antes = 0;
  let pronto = false;
  let rompeu = false;
  const vivo = botao && !calmo ? CampoVivo.de(botao) : null;
  const textoAntes = botao?.textContent;
  menu.style.opacity = "0";

  const passo = (agora: number) => {
    // O Radix deixa o menu fora da tela até saber onde ele vai.
    if (!pronto && caixa.style.transform.includes("-200%")) {
      quadro = requestAnimationFrame(passo);
      return;
    }
    const lado = menu.dataset.side;
    if (!pronto) {
      pronto = true;
      menu.style.removeProperty("opacity");
      if (calmo || !botao || lado === "left" || lado === "right") {
        menu.animate([{ opacity: 0 }, {}], { duration: 160, easing: "ease-out" });
        return;
      }
      const volta = voltando.get(botao);
      if (volta) {
        pos.x = volta.onde();
        volta.parar();
      }
      corpo = criarCorpo(menu, caixa);
      const d = lado === "top" ? -1 : 1;
      vivo?.cutucar();
      pecasDe(menu).forEach((p, i) =>
        p.animate([{ opacity: 0, translate: `0 ${-8 * d}px`, filter: "blur(5px)" }, { filter: "blur(0px)" }], {
          duration: ITEM.dura,
          delay: ITEM.espera + Math.min(i, ITEM.fila) * ITEM.passo,
          easing: "cubic-bezier(.22,1,.36,1)",
          fill: "backwards",
        }),
      );
      antes = agora - 16;
    }
    if (!corpo || !botao) return;
    const dt = Math.min((agora - antes) / 1000, 1 / 30);
    antes = agora;
    const a = stepSpring(pos, 1, ABRE.omega, ABRE.zeta, dt);
    const preso = pos.x < SOLTA;
    const b = stepSpring(ponte, preso ? 1 : 0, preso ? PRENDE.omega : AFINA.omega, 1, dt);
    const d = lado === "top" ? -1 : 1;
    if (!rompeu) {
      vivo?.puxar(ponte.x * suave(0, 0.12, pos.x), d);
      if (!preso && ponte.x < ROMPE) {
        rompeu = true;
        vivo?.romper();
      }
    }
    // O tranco joga o menu para o outro lado, com metade da força.
    const tranco = vivo?.tranco ?? 0;
    menu.style.translate = `0 ${(-tranco * 0.5).toFixed(2)}px`;
    if (a || (b && ponte.x > 0.01) || Math.abs(tranco) > 0.15) {
      corpo.desenhar(vivo?.rect() ?? botao.getBoundingClientRect(), pos.x, ponte.x);
      quadro = requestAnimationFrame(passo);
    } else {
      menu.style.removeProperty("translate");
      corpo.tirar();
      corpo = null;
    }
  };
  quadro = requestAnimationFrame(passo);

  return () => {
    cancelAnimationFrame(quadro);
    const lado = menu.dataset.side;
    if (!pronto || calmo) return;
    vivo?.puxar(0, lado === "top" ? -1 : 1);
    if (botao && botao.textContent !== textoAntes) trazerValor(botao, lado === "top" ? -1 : 1);
    fechar(menu, caixa, botao, lado === "left" || lado === "right" ? null : pos.x, corpo);
  };
}

function fechar(menu: HTMLElement, caixa: HTMLElement, botao: HTMLElement | null, deOnde: number | null, corpoAberto: { tirar: () => void } | null) {
  const pai = caixa.parentElement;
  if (!pai) return;
  corpoAberto?.tirar();
  const rolagem = menu.querySelector("[data-radix-select-viewport]")?.scrollTop ?? 0;
  const copia = caixa.cloneNode(true) as HTMLElement;
  copia.setAttribute("aria-hidden", "true");
  copia.setAttribute("inert", "");
  copia.style.pointerEvents = "none";
  copia.querySelectorAll("[id]").forEach((e) => e.removeAttribute("id"));
  const menuCopia = copia.firstElementChild as HTMLElement;
  menuCopia.style.setProperty("pointer-events", "none", "important");
  pai.append(copia);
  const lista = copia.querySelector("[data-radix-select-viewport]");
  if (lista) lista.scrollTop = rolagem;

  let vivo = true;
  const parar = () => {
    if (!vivo) return;
    vivo = false;
    copia.remove();
    if (botao) voltando.delete(botao);
  };
  // Se o menu continua na página, foi o React remontando, não um fechamento.
  queueMicrotask(() => { if (menu.isConnected) parar(); });

  if (!botao || deOnde === null) {
    copia.animate([{}, { opacity: 0 }], { duration: 120, fill: "forwards" }).onfinish = parar;
    return;
  }
  const pos: Spring = { x: deOnde, v: 0 };
  const ponte: Spring = { x: 0, v: 0 };
  voltando.get(botao)?.parar();
  voltando.set(botao, { onde: () => pos.x, parar });
  const campo = CampoVivo.de(botao);
  const d = menuCopia.dataset.side === "top" ? -1 : 1;
  menuCopia.style.removeProperty("translate");
  const corpo = criarCorpo(menuCopia, copia);
  for (const p of pecasDe(menuCopia)) p.animate([{}, { opacity: 0, filter: "blur(3px)" }], { duration: 110, easing: "ease-out", fill: "forwards" });
  let antes = performance.now();
  const passo = (agora: number) => {
    if (!vivo) return;
    const b = campo.rect();
    // O botão sumiu junto (fechou o modal, trocou de tela): a cópia não fica para trás.
    if (!botao.isConnected || !b.width) return parar();
    const dt = Math.min(Math.max((agora - antes) / 1000, 0), 1 / 30);
    antes = agora;
    stepSpring(pos, 0, FECHA.omega, FECHA.zeta, dt);
    stepSpring(ponte, pos.x < 0.55 ? 1 : 0, PRENDE.omega, 1, dt);
    if (pos.x < 0.01) {
      campo.receber();
      return parar();
    }
    campo.puxar(ponte.x * suave(0, 0.12, pos.x), d);
    corpo.desenhar(b, pos.x, ponte.x);
    requestAnimationFrame(passo);
  };
  corpo.desenhar(botao.getBoundingClientRect(), pos.x, 0);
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
