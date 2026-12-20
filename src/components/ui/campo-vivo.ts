import { saturate, stepSpring, type Spring } from "./vidro/physics";

/*
  O botão que vira menu (Select, data, horário…), antes e depois de virar: incha e
  acende no toque, é jogado para baixo quando o menu vai abrir, some enquanto o menu
  está no lugar dele e, na volta, o texto reaparece da esquerda para a direita.

  Quem se mexe é uma "pele" com o fundo do botão, mais os filhos dele. A caixa do
  botão fica parada: a posição e a largura do menu são medidas nela.
*/
const PRESS = { omega: 24, zeta: 0.5 };
/** Tranco do clique (MORPH da Liquid Glass: kick, throw, swing). */
const QUEDA = { omega: 6.19, zeta: 0.6, impulso: 80 };
const INCHA = 3;

const vivos = new WeakMap<HTMLElement, CampoVivo>();
const calmo = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export class CampoVivo {
  private press: Spring = { x: 0, v: 0 };
  private queda: Spring = { x: 0, v: 0 };
  private luz: Spring = { x: 0, v: 0 };
  private apertado = false;
  private pele: HTMLSpanElement | null = null;
  private brilho: HTMLSpanElement | null = null;
  private quadro = 0;
  private antes = 0;

  constructor(private botao: HTMLElement) {}

  static de(botao: HTMLElement) {
    let v = vivos.get(botao);
    if (!v) vivos.set(botao, (v = new CampoVivo(botao)));
    return v;
  }

  apertar(x: number, y: number) {
    this.apertado = true;
    this.acordar();
    const r = this.botao.getBoundingClientRect();
    this.brilho?.style.setProperty("background", `radial-gradient(circle ${Math.max(r.height * 1.6, 60)}px at ${x - r.left}px ${y - r.top}px, rgba(255,255,255,.2), transparent)`);
  }
  soltar() { this.apertado = false; }
  /** O menu vai abrir: o botão é jogado para baixo e volta balançando. */
  atirar() { this.queda.v += QUEDA.impulso; this.acordar(); }
  /** Com o menu no lugar dele o botão some; ele continua lá para o foco e o teclado. */
  cobrir(sim: boolean) {
    if (sim) {
      this.botao.style.setProperty("transition", "none", "important");
      this.botao.style.setProperty("opacity", "0", "important");
    } else {
      this.botao.style.removeProperty("opacity");
      if (!this.pele) this.botao.style.removeProperty("transition");
    }
  }
  /** O menu voltou a ser botão: um leve inchaço, e o texto entra saindo do desfoque. */
  receber() {
    this.cobrir(false);
    this.press.v += 8;
    this.acordar();
    for (const f of this.filhos())
      f.animate(
        f instanceof SVGElement
          ? [{ opacity: 0 }, {}]
          : [
              { maskImage: "linear-gradient(90deg,#000 40%,transparent 60%)", maskSize: "260% 100%", maskPosition: "100% 0", filter: "blur(7px)" },
              { maskImage: "linear-gradient(90deg,#000 40%,transparent 60%)", maskSize: "260% 100%", maskPosition: "0% 0", filter: "blur(0px)" },
            ],
        { duration: 380, easing: "cubic-bezier(.22,1,.36,1)" },
      );
  }

  /** Onde o botão está desenhado agora. */
  rect() {
    const r = this.botao.getBoundingClientRect();
    const g = this.press.x * INCHA;
    return new DOMRect(r.left - g, r.top - g + this.queda.x, r.width + 2 * g, r.height + 2 * g);
  }

  private filhos() {
    return ([...this.botao.children] as (HTMLElement | SVGElement)[]).filter((f) => f !== this.pele && "style" in f);
  }

  private acordar() {
    if (this.quadro || calmo()) return;
    this.vestir();
    this.antes = performance.now() - 16;
    this.quadro = requestAnimationFrame(this.passo);
  }

  private vestir() {
    if (this.pele) return;
    const b = this.botao, e = getComputedStyle(b);
    const pele = document.createElement("span");
    pele.setAttribute("aria-hidden", "true");
    pele.setAttribute("data-pele", "");
    // `--campo-borda` vem do próprio botão: a pele clareia e apaga junto com ele.
    pele.style.cssText = `position:absolute;inset:0;z-index:-1;pointer-events:none;border-radius:${e.borderTopLeftRadius};background:${e.backgroundColor};box-shadow:var(--campo-borda, ${e.boxShadow === "none" ? "0 0 #0000" : e.boxShadow});transition:box-shadow .25s`;
    this.brilho = document.createElement("span");
    this.brilho.style.cssText = "position:absolute;inset:0;border-radius:inherit;opacity:0";
    pele.append(this.brilho);
    if (e.position === "static") b.style.position = "relative";
    b.style.isolation = "isolate";
    b.style.setProperty("transition", "none", "important");
    b.style.setProperty("background", "transparent", "important");
    b.style.setProperty("border-color", "transparent", "important");
    b.style.setProperty("box-shadow", "none", "important");
    b.append(pele);
    this.pele = pele;
  }

  private despir() {
    const b = this.botao;
    this.pele?.remove();
    this.pele = this.brilho = null;
    for (const p of ["background", "border-color", "box-shadow"]) b.style.removeProperty(p);
    void b.offsetWidth; // aplica sem transição antes de devolvê-la
    if (!b.style.opacity) b.style.removeProperty("transition");
    b.style.removeProperty("position");
    b.style.removeProperty("isolation");
    for (const f of this.filhos()) { f.style.removeProperty("translate"); f.style.removeProperty("scale"); }
  }

  private passo = (agora: number) => {
    const dt = Math.min(Math.max((agora - this.antes) / 1000, 0), 1 / 30);
    this.antes = agora;
    const a = stepSpring(this.press, this.apertado ? 1 : 0, PRESS.omega, PRESS.zeta, dt);
    stepSpring(this.queda, 0, QUEDA.omega, QUEDA.zeta, dt);
    const b = Math.abs(this.queda.x) > 0.05 || Math.abs(this.queda.v) > 1;
    const c = stepSpring(this.luz, this.apertado ? 1 : 0, this.apertado ? 30 : 7, 1, dt);
    if (!this.botao.isConnected || !(a || b || c || this.apertado)) {
      this.quadro = 0;
      this.queda.x = this.queda.v = 0;
      this.despir();
      return;
    }
    if (this.pele) {
      const g = this.press.x * INCHA, y = this.queda.x;
      this.pele.style.inset = `${y - g}px ${-g}px ${-y - g}px`;
      if (this.brilho) this.brilho.style.opacity = saturate(this.luz.x).toFixed(3);
      for (const f of this.filhos()) {
        f.style.translate = `0 ${y.toFixed(2)}px`;
        f.style.scale = (1 + this.press.x * 0.025).toFixed(4);
      }
    }
    this.quadro = requestAnimationFrame(this.passo);
  };
}

// Um ouvinte para todos: o campo responde no toque, antes de o menu existir.
if (typeof document !== "undefined") {
  let atual: CampoVivo | null = null;
  document.addEventListener("pointerdown", (e) => {
    const b = (e.target as Element | null)?.closest?.<HTMLElement>("[data-menu-gatilho]:not(:disabled)");
    if (!b || e.button !== 0) return;
    atual = CampoVivo.de(b);
    atual.apertar(e.clientX, e.clientY);
  }, true);
  for (const t of ["pointerup", "pointercancel", "blur"] as const)
    window.addEventListener(t, () => { atual?.soltar(); atual = null; }, true);
}
