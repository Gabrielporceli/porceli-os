import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Edit2 } from "iconsax-react";
import { Card } from "@/components/ui/card";
import { AnimatedValue } from "@/components/ui/AnimatedValue";
import { useMetaMensal } from "@/hooks/useMetaMensal";
import { cn } from "@/lib/utils";

interface Props {
  /** Faturamento previsto do mês: pago + pendente, o mesmo número do card roxo. */
  previsto: number;
  className?: string;
}

const RAIO = 44;
const VOLTA = 2 * Math.PI * RAIO;
const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

/**
 * Meta do mês: quanto do faturamento previsto já cobre a meta, num anel.
 * O lápis troca a meta ali mesmo. Passou de 100%, o anel fica verde.
 */
export function MetaMesCard({ previsto, className }: Props) {
  const { meta, salvar } = useMetaMensal();
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState("");
  // Começa vazio e enche ao entrar na tela.
  const [cheio, setCheio] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setCheio(true), 80);
    return () => clearTimeout(t);
  }, []);

  const pct = previsto / meta;
  const falta = meta - previsto;
  const batida = falta <= 0;
  const arco = cheio ? Math.max(0, Math.min(1, pct)) : 0;

  const abrir = () => {
    setTexto(String(meta));
    setEditando(true);
  };
  const confirmar = () => {
    const valor = Number(texto);
    setEditando(false);
    if (valor > 0 && valor !== meta) salvar(valor);
  };

  return (
    <Card className={cn("surface-flat flex flex-col p-5", className)}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] font-black uppercase tracking-widest text-white/50">Meta do mês</p>
        <button type="button" onClick={abrir} title="Trocar a meta" aria-label="Trocar a meta" className="acao-vidro so-icone">
          <Edit2 size={14} color="currentColor" />
        </button>
      </div>

      <div className="relative m-auto my-3 grid aspect-square w-full max-w-[188px] place-items-center md:my-auto">
        <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx="50" cy="50" r={RAIO} fill="none" stroke="#fff" strokeOpacity=".12" strokeWidth="8" />
          <circle
            cx="50" cy="50" r={RAIO} fill="none"
            stroke={batida ? "#34d399" : "#9b6bef"}
            strokeWidth="8" strokeLinecap="round"
            strokeDasharray={`${VOLTA * arco} ${VOLTA}`}
            strokeOpacity={arco > 0 ? 1 : 0}
            style={{ transition: "stroke-dasharray 1s cubic-bezier(.22,1,.36,1), stroke .4s" }}
          />
        </svg>
        <div className="relative text-center">
          <p className="text-4xl font-semibold tracking-tighter text-white tabular-nums">
            <AnimatedValue value={`${Math.round(pct * 100)}%`} />
          </p>
          <p className="mt-1 text-xs text-white/60">de {reais(meta)}</p>
        </div>
      </div>

      <div className="flex h-9 items-center justify-center">
        <AnimatePresence mode="wait" initial={false}>
          {editando ? (
            <motion.form
              key="editar"
              initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }}
              onSubmit={(e) => { e.preventDefault(); confirmar(); }}
              className="flex items-center gap-2"
            >
              <label className="flex h-9 items-center gap-1.5 rounded-xl bg-white/[0.08] px-3 text-sm text-white/60 focus-within:bg-white/[0.12]">
                R$
                <input
                  autoFocus
                  aria-label="Meta de faturamento do mês, em reais"
                  inputMode="numeric"
                  value={texto ? Number(texto).toLocaleString("pt-BR") : ""}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setTexto(e.target.value.replace(/\D/g, "").slice(0, 9))}
                  onKeyDown={(e) => e.key === "Escape" && setEditando(false)}
                  className="w-20 bg-transparent font-semibold tabular-nums text-white outline-none"
                />
              </label>
              <button type="submit" className="acao-vidro">Salvar</button>
            </motion.form>
          ) : (
            <motion.p
              key="falta"
              initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }}
              className="text-center text-sm text-white/70"
            >
              {batida
                ? <>Meta batida{falta < 0 && <>, <b className="font-semibold text-white">{reais(-falta)}</b> acima</>}</>
                : <>Faltam <b className="font-semibold text-white">{reais(falta)}</b> para chegar lá</>}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </Card>
  );
}
