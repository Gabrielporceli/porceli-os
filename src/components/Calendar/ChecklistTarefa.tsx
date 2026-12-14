import { useEffect, useState } from "react";
import { TickCircle } from "iconsax-react";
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
 * Próximo item do checklist dentro do card do dia: clicar marca como feito e
 * já mostra o seguinte. Sem checklist, não aparece.
 */
export function ProximoItemChecklist({ taskId }: { taskId: string }) {
  const itens = useChecklist(taskId);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(false);
  if (!itens?.length) return null;

  const feitos = itens.filter((i) => i.feito).length;
  const proximo = itens.find((i) => !i.feito);
  const parar = (e: React.SyntheticEvent) => e.stopPropagation();

  if (!proximo) {
    return (
      <div onClick={parar} className="mt-3 flex items-center gap-2 text-xs font-semibold text-green-400/90">
        <TickCircle size={16} variant="Bold" />
        Checklist concluído · {itens.length} de {itens.length}
      </div>
    );
  }

  const marcar = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setSalvando(true);
    setErro(false);
    if (!(await alternarItem(taskId, proximo))) setErro(true);
    setSalvando(false);
  };

  return (
    <div onClick={parar} className="mt-3 border-t border-white/[0.06] pt-3">
      <button
        type="button"
        onClick={marcar}
        disabled={salvando}
        title="Marcar como feito"
        className="group/item flex w-full items-center gap-3 rounded-xl bg-white/[0.04] px-3 py-2 text-left transition-colors hover:bg-white/[0.08] disabled:opacity-60"
      >
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/40 transition-colors group-hover/item:border-green-400">
          <TickCircle size={14} variant="Bold" className="text-green-400 opacity-0 transition-opacity group-hover/item:opacity-100" />
        </span>
        <span className="min-w-0 flex-1 truncate text-sm text-white/85">{proximo.texto}</span>
        <span className="shrink-0 text-[11px] font-bold text-white/40">{feitos}/{itens.length}</span>
      </button>
      {erro && <p className="mt-1 text-[11px] text-red-300">Não consegui salvar. Tente de novo.</p>}
    </div>
  );
}
