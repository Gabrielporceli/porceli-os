import { useEffect, useState } from "react";
import { ArrowDown2, TickCircle } from "iconsax-react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { alternarItem, carregarChecklists, tarefaProvisoria, useChecklist, type ItemChecklist } from "./checklistStore";

/**
 * Checklist da tarefa do Notion (blocos "to-do" da página), no modal de editar
 * tarefa do Calendário. Marcar ou desmarcar grava na hora no Notion. Tarefa sem
 * checklist não mostra nada.
 */
export function ChecklistTarefa({ taskId }: { taskId: string }) {
  const itens = useChecklist(taskId);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState<string | null>(null);
  const provisoria = tarefaProvisoria(taskId);

  useEffect(() => {
    setErro("");
    if (provisoria) return;
    carregarChecklists([taskId], true).then((ok) => !ok && setErro("Não consegui ler o checklist."));
  }, [taskId, provisoria]);

  const alternar = async (item: ItemChecklist) => {
    setSalvando(item.id);
    if (!(await alternarItem(taskId, item))) setErro("Não consegui salvar. Tente de novo.");
    setSalvando(null);
  };

  if (provisoria) return <p className="text-xs text-white/40">Salvando no Notion… abra de novo em instantes para ver o checklist.</p>;
  if (erro && !itens) return <p className="text-xs text-white/40">{erro}</p>;
  if (!itens) return <p className="text-xs text-white/30">Carregando checklist…</p>;
  if (!itens.length) return null;

  const feitos = itens.filter((i) => i.feito).length;
  return (
    <div className="space-y-2 pt-1">
      <label className="text-[10px] font-bold text-white/40 uppercase tracking-[0.2em]">
        Checklist · {feitos} de {itens.length}
      </label>
      <div className="space-y-1.5 rounded-xl bg-white/[0.03] p-3">
        {itens.map((i) => (
          <button
            type="button"
            key={i.id}
            disabled={salvando === i.id}
            onClick={() => alternar(i)}
            className="flex w-full items-start gap-3 rounded-lg px-1 py-1 text-left text-sm text-white/80 hover:bg-white/[0.03]"
          >
            {i.feito
              ? <TickCircle size={16} variant="Bold" className="mt-0.5 shrink-0 text-green-400" />
              : <span className="mt-0.5 h-4 w-4 shrink-0 rounded-full border border-white/35" />}
            <span className={i.feito ? "text-white/40 line-through" : ""}>{i.texto}</span>
          </button>
        ))}
      </div>
      {erro && <p className="text-xs text-red-300">{erro}</p>}
    </div>
  );
}

/**
 * Checklist dentro do card do dia. Fechado: só o próximo item; clicar risca o
 * item, marca no Notion e desliza para o seguinte. A seta abre todas as etapas
 * ali mesmo, sem abrir a atividade. Sem checklist, não aparece.
 */
export function ProximoItemChecklist({ taskId }: { taskId: string }) {
  const itens = useChecklist(taskId);
  const [riscando, setRiscando] = useState<string | null>(null);
  const [aberto, setAberto] = useState(false);
  const [salvando, setSalvando] = useState<string | null>(null);
  const [erro, setErro] = useState(false);
  if (!itens?.length) return null;

  const feitos = itens.filter((i) => i.feito).length;
  const proximo = itens.find((i) => !i.feito);
  // Durante a animação, o card continua mostrando o item que está sendo riscado.
  const mostrado = (riscando && itens.find((i) => i.id === riscando)) || proximo;
  const parar = (e: React.SyntheticEvent) => e.stopPropagation();

  const concluir = async (item: ItemChecklist) => {
    setErro(false);
    setRiscando(item.id);
    const [ok] = await Promise.all([alternarItem(taskId, item), new Promise((r) => setTimeout(r, 650))]);
    if (!ok) setErro(true);
    setRiscando(null);
  };

  const alternarNaLista = async (item: ItemChecklist) => {
    setErro(false);
    setSalvando(item.id);
    if (!(await alternarItem(taskId, item))) setErro(true);
    setSalvando(null);
  };

  const seta = (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); setAberto((v) => !v); }}
      title={aberto ? "Recolher etapas" : "Ver todas as etapas"}
      className="flex shrink-0 items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-bold text-white/40 transition-colors hover:bg-white/[0.06] hover:text-white/75"
    >
      {feitos}/{itens.length}
      <motion.span animate={{ rotate: aberto ? 180 : 0 }} transition={{ duration: 0.2 }} className="flex">
        <ArrowDown2 size={12} />
      </motion.span>
    </button>
  );

  return (
    <div onClick={parar} className="mt-3 border-t border-white/[0.06] pt-3">
      <AnimatePresence initial={false} mode="wait">
      {aberto ? (
        <motion.div
          key="aberto"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={TRANSICAO}
          className="space-y-1 overflow-hidden"
        >
          <div className="flex items-center justify-between pl-1">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/40">Etapas</span>
            {seta}
          </div>
          <div className="space-y-0.5">
            {itens.map((i, n) => (
              <motion.button
                type="button"
                key={i.id}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, ease: "easeOut", delay: 0.06 + n * 0.05 }}
                disabled={salvando === i.id}
                onClick={() => alternarNaLista(i)}
                className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-white/[0.05]"
              >
                <Bolinha feito={i.feito} />
                <span className={cn("transition-colors", i.feito ? "text-white/35 line-through" : "text-white/85")}>{i.texto}</span>
              </motion.button>
            ))}
          </div>
        </motion.div>
      ) : !mostrado ? (
        <motion.div
          key="concluido"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={TRANSICAO}
          className="flex items-center justify-between gap-2 overflow-hidden"
        >
          <span className="flex items-center gap-2 pl-1 text-xs font-semibold text-green-400/90">
            <TickCircle size={16} variant="Bold" />
            Checklist concluído
          </span>
          {seta}
        </motion.div>
      ) : (
        <motion.div
          key="proximo"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={TRANSICAO}
          className="flex items-center gap-2 overflow-hidden rounded-xl bg-white/[0.04] pr-1.5 transition-colors hover:bg-white/[0.07]"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.button
              key={mostrado.id}
              type="button"
              onClick={() => !riscando && concluir(mostrado)}
              title="Marcar como feito"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="group/item flex min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left"
            >
              <Bolinha feito={riscando === mostrado.id} hover />
              <span className="relative min-w-0 truncate text-sm">
                <span className={cn("transition-colors duration-300", riscando === mostrado.id ? "text-white/40" : "text-white/85")}>
                  {mostrado.texto}
                </span>
                <motion.span
                  aria-hidden
                  className="absolute left-0 top-1/2 h-px w-full origin-left bg-white/60"
                  initial={false}
                  animate={{ scaleX: riscando === mostrado.id ? 1 : 0 }}
                  transition={{ duration: 0.35, ease: "easeInOut" }}
                />
              </span>
            </motion.button>
          </AnimatePresence>
          {seta}
        </motion.div>
      )}
      </AnimatePresence>
      {erro && <p className="mt-1 pl-1 text-[11px] text-red-300">Não consegui salvar. Tente de novo.</p>}
    </div>
  );
}

/** Abrir e fechar partes do card: altura e opacidade juntas, sem corte seco. */
const TRANSICAO = { duration: 0.28, ease: [0.22, 1, 0.36, 1] as const };

/** Círculo da etapa: vazio, ou verde com ✓ (animado) quando feita. */
function Bolinha({ feito, hover = false }: { feito: boolean; hover?: boolean }) {
  return (
    <span className={cn(
      "relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors duration-200",
      feito ? "border-green-400" : "border-white/40",
      hover && !feito && "group-hover/item:border-green-400",
    )}>
      <motion.span
        initial={false}
        animate={{ scale: feito ? 1 : 0, opacity: feito ? 1 : 0 }}
        transition={{ type: "spring", stiffness: 500, damping: 28 }}
        className="flex"
      >
        <TickCircle size={20} variant="Bold" className="text-green-400" />
      </motion.span>
      {hover && !feito && (
        <TickCircle size={14} variant="Bold" className="absolute text-green-400 opacity-0 transition-opacity group-hover/item:opacity-60" />
      )}
    </span>
  );
}
