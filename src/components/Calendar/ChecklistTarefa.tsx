import { useEffect, useRef, useState } from "react";
import { ArrowDown2, CloseCircle, TickCircle } from "iconsax-react";
import { GripVertical } from "lucide-react";
import { AnimatePresence, motion, Reorder, useDragControls } from "framer-motion";
import { cn } from "@/lib/utils";
import { MarcaVidro } from "@/components/ui/marca-vidro";
import {
  alternarItem, carregarChecklists, editarTexto, gravarOrdem, mostrarOrdem, removerItem, tarefaProvisoria, useChecklist, type ItemChecklist,
} from "./checklistStore";

/**
 * Checklist da tarefa do Notion (blocos "to-do" da página), no modal de editar
 * tarefa do Calendário. Aqui é lugar de editar: clicar no texto edita o item, o X
 * tira, a alça (pontinhos) arrasta para mudar a ordem e só a caixinha marca como
 * feito. Marcar pelo texto fica no card do dia. Tarefa sem checklist não
 * mostra nada.
 */
export function ChecklistTarefa({ taskId }: { taskId: string }) {
  const itens = useChecklist(taskId);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState<string | null>(null);
  const provisoria = tarefaProvisoria(taskId);
  const [gravandoOrdem, setGravandoOrdem] = useState(false);
  const antesDoArrasto = useRef<ItemChecklist[] | null>(null);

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

  const renomear = async (item: ItemChecklist, texto: string) => {
    setErro("");
    if (!(await editarTexto(taskId, item, texto))) setErro("Não consegui salvar o texto. Tente de novo.");
  };

  const remover = async (item: ItemChecklist) => {
    setErro("");
    if (!(await removerItem(taskId, item))) setErro("Não consegui tirar o item. Tente de novo.");
  };

  const comecarArrasto = () => { if (!antesDoArrasto.current) antesDoArrasto.current = itens ?? []; };
  const soltar = async () => {
    const antes = antesDoArrasto.current;
    antesDoArrasto.current = null;
    if (!antes) return;
    setErro("");
    setGravandoOrdem(true);
    if (!(await gravarOrdem(taskId, antes))) setErro("Não consegui salvar a ordem. Tente de novo.");
    setGravandoOrdem(false);
  };

  if (provisoria) return <p className="text-xs text-white/50">Salvando no Notion… abra de novo em instantes para ver o checklist.</p>;
  if (erro && !itens) return <p className="text-xs text-white/50">{erro}</p>;
  if (!itens) return <p className="text-xs text-white/50">Carregando checklist…</p>;
  if (!itens.length) return null;

  const feitos = itens.filter((i) => i.feito).length;
  return (
    <div className="space-y-2 pt-1">
      <label className="text-[11px] font-bold text-white/50 uppercase tracking-widest">
        Checklist · {feitos} de {itens.length}
      </label>
      <Reorder.Group
        as="div"
        axis="y"
        values={itens}
        onReorder={(nova) => mostrarOrdem(taskId, nova)}
        className={cn("space-y-1 rounded-xl bg-white/[0.03] p-2 transition-opacity", gravandoOrdem && "pointer-events-none opacity-60")}
      >
        {itens.map((i) => (
          <LinhaTarefa
            key={i.id}
            item={i}
            salvando={salvando === i.id}
            onAlternar={() => alternar(i)}
            onRemover={() => remover(i)}
            onRenomear={(t) => renomear(i, t)}
            onComecar={comecarArrasto}
            onSoltar={soltar}
          />
        ))}
      </Reorder.Group>
      {gravandoOrdem && <p className="text-xs text-white/50">Salvando a ordem no Notion…</p>}
      {erro && <p className="text-xs text-red-300">{erro}</p>}
    </div>
  );
}

/** Uma linha do checklist da tarefa: alça para arrastar, item para marcar e X para tirar. */
function LinhaTarefa({
  item, salvando, onAlternar, onRemover, onRenomear, onComecar, onSoltar,
}: {
  item: ItemChecklist; salvando: boolean; onAlternar: () => void; onRemover: () => void;
  onRenomear: (texto: string) => void; onComecar: () => void; onSoltar: () => void;
}) {
  const controles = useDragControls();
  const [rascunho, setRascunho] = useState<string | null>(null);
  const salvar = () => {
    if (rascunho === null) return;
    const t = rascunho.trim();
    setRascunho(null);
    if (t && t !== item.texto) onRenomear(t);
  };
  return (
    <Reorder.Item
      as="div"
      value={item}
      dragListener={false}
      dragControls={controles}
      onDragEnd={onSoltar}
      whileDrag={{ scale: 1.02, boxShadow: "0 12px 30px rgba(0,0,0,0.35)", zIndex: 10 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="group relative flex items-center gap-1 rounded-lg bg-transparent pr-1 hover:bg-white/[0.03]"
    >
      <button
        type="button"
        onPointerDown={(e) => { e.preventDefault(); onComecar(); controles.start(e); }}
        className="flex h-6 w-5 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-white/25 transition-colors hover:text-white/70 active:cursor-grabbing"
        title="Arrastar para mudar a ordem"
        aria-label={`Mover "${item.texto}"`}
      >
        <GripVertical size={14} />
      </button>
      <button
        type="button"
        disabled={salvando}
        onClick={onAlternar}
        className="shrink-0"
        title={item.feito ? "Desmarcar" : "Marcar como feito"}
        aria-label={item.feito ? `Desmarcar "${item.texto}"` : `Marcar "${item.texto}" como feito`}
      >
        <MarcaVidro marcada={item.feito} tamanho={18} />
      </button>
      <input
        value={rascunho ?? item.texto}
        onChange={(e) => setRascunho(e.target.value)}
        onBlur={salvar}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); (e.target as HTMLInputElement).blur(); }
          if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setRascunho(null); (e.target as HTMLInputElement).blur(); }
        }}
        aria-label={`Texto do item "${item.texto}"`}
        className={cn(
          "ml-2 min-w-0 flex-1 rounded-md !bg-transparent !border-0 !shadow-none px-1 py-1 !h-auto text-sm outline-none transition-colors focus:!bg-white/[0.06]",
          item.feito ? "text-white/50 line-through focus:no-underline" : "text-white/80",
        )}
      />
      <button
        type="button"
        onClick={onRemover}
        className="mr-1 shrink-0 text-white/50 opacity-0 transition-all hover:text-white/80 group-hover:opacity-100 focus:opacity-100 [@media(hover:none)]:opacity-100"
        title="Tirar item"
        aria-label={`Tirar "${item.texto}"`}
      >
        <CloseCircle size={16} />
      </button>
    </Reorder.Item>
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
      className="flex shrink-0 items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-bold text-white/50 transition-colors hover:bg-white/[0.06] hover:text-white"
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
            <span className="text-[11px] font-bold uppercase tracking-widest text-white/50">Etapas</span>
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
                className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-white/[0.06]"
              >
                <MarcaVidro marcada={i.feito} tamanho={18} />
                <span className={cn("transition-colors", i.feito ? "text-white/50 line-through" : "text-white")}>{i.texto}</span>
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
          className="flex items-center gap-2 overflow-hidden rounded-xl bg-white/[0.03] pr-1.5 transition-colors hover:bg-white/[0.06]"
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
              className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left"
            >
              <MarcaVidro marcada={riscando === mostrado.id} tamanho={18} />
              <span className="relative min-w-0 truncate text-sm">
                <span className={cn("transition-colors duration-300", riscando === mostrado.id ? "text-white/50" : "text-white")}>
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
