# Vidro dos controles (checkbox e interruptor)

Renderizador da [Liquid Glass](https://github.com/bilalgursen/liquid-glass) (MIT, ver `LICENSE`), trazido sem dependência nova:
um único WebGL2 desenha todos os controles da página. Carrega sob demanda; enquanto não chega, ou em
aparelho sem WebGL2, o controle mostra o desenho em CSS.

Mudanças da Porceli:
- luz da borda, reflexo e dispersão neutros (a lib pinta a borda de azul, e isso aparecia no clique);
- cores da paleta do OS em `tokens.ts` (roxo `#6829c0`, cinza `#343133`);
- comportamento (teclado, formulário) fica com o Radix, que o OS já usa.

`--glass-surface` (hexadecimal) diz ao vidro a cor do que está embaixo dele. O padrão é o cinza dos cards.
