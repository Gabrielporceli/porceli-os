import { saturate, stepSpring, type Spring } from "./vidro/physics";

/*
  O botão de um menu (Select, data, horário…) com corpo elástico: incha no toque e
  acende onde o dedo encosta, estica na direção do menu enquanto o pescoço segura,
  leva o tranco quando ele rompe e outro quando o menu volta para dentro.

  Quem se mexe é uma "pele" com o fundo e a borda do botão, mais os filhos dele. A
  caixa do botão fica parada: a posição e a largura do menu são medidas nela.
*/
const PRESS = { omega: 24, zeta: 0.5 };
const PUXAO = { omega: 30, zeta: 0.62 };
const TRANCO = { omega: 20, zeta: 0.27 };
/** Pixels: quanto incha, quanto a borda vai atrás do menu, quanto a outra acompanha e quanto estreita. */
const INCHA = 3, ESTICA = 5.5, ACOMPANHA = 1.5, ESTREITA = 2.5;

const APAGA = ["background", "border-color", "box-shadow", "transition"] as const;
const vivos = new WeakMap<HTMLElement, CampoVivo>();
const calmo = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export class CampoVivo {
  private press: Spring = { x: 0, v: 0 };
  private puxao: Spring = { x: 0, v: 0 };
  private solavanco: Spring = { x: 0, v: 0 };
  private luz: Spring = { x: 0, v: 0 };
  private apertado = false;
  private alvoPuxao = 0;
  private d = 1;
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

  apertar(x?: number, y?: number) {
    this.apertado = true;
    this.acordar();
    const r = this.botao.getBoundingClientRect();
    this.brilho?.style.setProperty("background", `radial-gradient(circle ${Math.max(r.height * 1.6, 60)}px at ${(x ?? r.left + r.width / 2) - r.left}px ${(y ?? r.top + r.height / 2) - r.top}px, rgba(255,255,255,.2), transparent)`);
  }
  soltar() { this.apertado = false; }
  /** Pelo teclado não há toque: um empurrãozinho no lugar dele. */
  cutucar() { if (this.press.x < 0.1) this.press.v += 9; this.acordar(); }
  /** `quanto` 0–1: o pescoço segurando. `d` 1 = menu embaixo, -1 = em cima. */
  puxar(quanto: number, d: number) { this.alvoPuxao = quanto; this.d = d; if (quanto > 0.01) this.acordar(); }
  /** Pescoço rompeu: o botão pula para longe do menu e volta balançando. */
  romper() { this.alvoPuxao = 0; this.solavanco.v -= this.d * 85; this.acordar(); }
  /** O menu voltou para dentro. */
  receber() { this.alvoPuxao = 0; this.solavanco.v -= this.d * 60; this.press.v += 11; this.acordar(); }
  get tranco() { return this.solavanco.x; }

  private folgas() {
    const g = this.press.x * INCHA, p = this.puxao.x, s = this.solavanco.x;
    const perto = g + p * ESTICA, longe = g - p * ACOMPANHA;
    const [cima, baixo] = this.d > 0 ? [longe, perto] : [perto, longe];
    return { lado: g - p * ESTREITA, cima: cima - s, baixo: baixo + s };
  }

  /** Onde o botão está desenhado agora. */
  rect() {
    const r = this.botao.getBoundingClientRect();
    if (!this.pele) return r;
    const f = this.folgas();
    return new DOMRect(r.left - f.lado, r.top - f.cima, r.width + 2 * f.lado, r.height + f.cima + f.baixo);
  }

  private acordar() {
    if (this.quadro) return;
    this.vestir();
    this.antes = performance.now() - 16;
    this.quadro = requestAnimationFrame(this.passo);
  }

  private vestir() {
    if (this.pele || calmo()) return;
    const b = this.botao, e = getComputedStyle(b);
    const pele = document.createElement("span");
    pele.setAttribute("aria-hidden", "true");
    pele.setAttribute("data-pele", "");
    // `--campo-borda` vem do próprio botão: a borda da pele acende e apaga junto com a dele.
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
    for (const p of APAGA) if (p !== "transition") b.style.removeProperty(p);
    void b.offsetWidth; // aplica sem transição antes de devolvê-la
    b.style.removeProperty("transition");
    b.style.removeProperty("position");
    b.style.removeProperty("isolation");
    for (const f of b.children) if (f instanceof HTMLElement || f instanceof SVGElement) { f.style.removeProperty("translate"); f.style.removeProperty("scale"); }
  }

  private passo = (agora: number) => {
    const dt = Math.min(Math.max((agora - this.antes) / 1000, 0), 1 / 30);
    this.antes = agora;
    const a = stepSpring(this.press, this.apertado ? 1 : 0, PRESS.omega, PRESS.zeta, dt);
    const b = stepSpring(this.puxao, this.alvoPuxao, PUXAO.omega, PUXAO.zeta, dt);
    stepSpring(this.solavanco, 0, TRANCO.omega, TRANCO.zeta, dt);
    const c = Math.abs(this.solavanco.x) > 0.05 || Math.abs(this.solavanco.v) > 1;
    const l = stepSpring(this.luz, this.apertado ? 1 : 0, this.apertado ? 30 : 7, 1, dt);
    if (!this.botao.isConnected || !(a || b || c || l || this.apertado || this.alvoPuxao > 0.01)) {
      this.quadro = 0;
      this.solavanco.x = this.solavanco.v = 0;
      this.despir();
      return;
    }
    if (this.pele) {
      const f = this.folgas();
      this.pele.style.inset = `${-f.cima}px ${-f.lado}px ${-f.baixo}px`;
      if (this.brilho) this.brilho.style.opacity = saturate(this.luz.x).toFixed(3);
      const y = (f.baixo - f.cima) / 2, k = 1 + this.press.x * 0.025;
      for (const filho of this.botao.children)
        if (filho !== this.pele && (filho instanceof HTMLElement || filho instanceof SVGElement)) {
          filho.style.translate = `0 ${y.toFixed(2)}px`;
          filho.style.scale = k.toFixed(4);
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
