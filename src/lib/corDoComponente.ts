/**
 * Descobre a cor "de marca" de um componente clicável: roxo no botão roxo,
 * vermelho no de excluir, verde no de confirmar. Sem cor (cinza, vidro,
 * preto, branco) devolve null.
 *
 * Olha o fundo do próprio elemento, depois as camadas de dentro que cobrem
 * boa parte dele (os botões de vidro pintam a cor num filho) e, por último, a
 * cor do texto — é o caso de "Excluir" em vermelho sem fundo.
 */
const COBRE = 0.3;

function viva(css: string): string | null {
  for (const m of css.matchAll(/rgba?\(([^)]+)\)/g)) {
    const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    if (a < 0.12) continue;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const croma = max - min;
    // Pouca saturação é cinza (o #2F2D2E da paleta tem croma 2).
    if (croma < 20 || croma / max < 0.3) continue;
    // Qualquer tom do roxo da marca (dia do calendário, hover) vira o próprio.
    if (max === b && r > g) {
      const matiz = 240 + (60 * (r - g)) / croma;
      if (matiz > 250 && matiz < 280) return "rgb(104, 41, 192)";
    }
    // Tom escuro (o vermelho fechado do "Renovar") sobe até dar para ver.
    const k = max < 190 ? 190 / max : 1;
    return `rgb(${Math.round(r * k)}, ${Math.round(g * k)}, ${Math.round(b * k)})`;
  }
  return null;
}

function doFundo(el: Element): string | null {
  for (const pseudo of [undefined, "::before", "::after"]) {
    const s = getComputedStyle(el, pseudo);
    if (pseudo && s.content === "none") continue;
    if (Number(s.opacity) < 0.1) continue;
    const cor = viva(s.backgroundColor) ?? viva(s.backgroundImage);
    if (cor) return cor;
  }
  return null;
}

export function corDoComponente(el: Element): string | null {
  const proprio = doFundo(el);
  if (proprio) return proprio;

  const r = el.getBoundingClientRect();
  const area = r.width * r.height;
  let vistos = 0;
  for (const f of el.querySelectorAll("*")) {
    if (++vistos > 60) break;
    if (f instanceof SVGElement) continue;
    const q = f.getBoundingClientRect();
    if (q.width * q.height < area * COBRE) continue;
    const cor = doFundo(f);
    if (cor) return cor;
  }
  return viva(getComputedStyle(el).color);
}
