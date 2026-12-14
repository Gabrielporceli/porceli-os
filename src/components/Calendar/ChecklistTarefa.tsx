import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

type Item = { id: string; texto: string; feito: boolean };

/**
 * Checklist da tarefa do Notion (blocos "to-do" da página), no modal de editar
 * tarefa do Calendário. Marcar ou desmarcar grava na hora no Notion. Tarefa sem
 * checklist não mostra nada.
 */
export function ChecklistTarefa({ taskId }: { taskId: string }) {
  const [itens, setItens] = useState<Item[] | null>(null);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    setItens(null);
    setErro("");
    supabase.functions.invoke("notion-tasks", { body: { action: "GET_CHECKLIST", task_id: taskId } })
      .then(({ data, error }) => {
        if (!vivo) return;
        if (error || data?.error) setErro("Não consegui ler o checklist.");
        else setItens((data?.itens ?? []) as Item[]);
      });
    return () => { vivo = false; };
  }, [taskId]);

  const alternar = async (item: Item) => {
    setSalvando(item.id);
    setItens((l) => l?.map((i) => (i.id === item.id ? { ...i, feito: !i.feito } : i)) ?? null);
    const { data, error } = await supabase.functions.invoke("notion-tasks", {
      body: { action: "SET_CHECKLIST_ITEM", block_id: item.id, checked: !item.feito },
    });
    if (error || data?.error) {
      setItens((l) => l?.map((i) => (i.id === item.id ? { ...i, feito: item.feito } : i)) ?? null);
      setErro("Não consegui salvar. Tente de novo.");
    }
    setSalvando(null);
  };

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
          <label key={i.id} className="flex cursor-pointer items-start gap-3 rounded-lg px-1 py-1 text-sm text-white/80 hover:bg-white/[0.03]">
            <input
              type="checkbox"
              checked={i.feito}
              disabled={salvando === i.id}
              onChange={() => alternar(i)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-white"
            />
            <span className={i.feito ? "text-white/40 line-through" : ""}>{i.texto}</span>
          </label>
        ))}
      </div>
      {erro && <p className="text-xs text-red-300">{erro}</p>}
    </div>
  );
}
