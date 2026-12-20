import * as React from "react";

/*
  Lista que rola dentro de um menu: a ponta que ainda tem item escondido some aos
  poucos, como na lista de atividades do dia. Sem nada escondido, não apaga nada.
  Uso: <div ref={useEsmaecer()} className="esmaecer overflow-y-auto">
*/
export function useEsmaecer() {
  const soltar = React.useRef<(() => void) | null>(null);
  return React.useCallback((el: HTMLElement | null) => {
    soltar.current?.();
    soltar.current = null;
    if (!el) return;
    const medir = () => {
      el.toggleAttribute("data-mais-acima", el.scrollTop > 4);
      el.toggleAttribute("data-mais-abaixo", el.scrollTop + el.clientHeight < el.scrollHeight - 4);
    };
    medir();
    el.addEventListener("scroll", medir, { passive: true });
    const olho = new ResizeObserver(medir);
    olho.observe(el);
    soltar.current = () => {
      el.removeEventListener("scroll", medir);
      olho.disconnect();
    };
  }, []);
}
