import { useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Checklists das tarefas do Notion, compartilhados entre o card do dia (próximo
 * item) e o modal de editar (lista inteira): marcar num lugar aparece no outro.
 */
export type ItemChecklist = { id: string; texto: string; feito: boolean };

let cache: Record<string, ItemChecklist[]> = {};
const pedidos = new Set<string>();
const ouvintes = new Set<() => void>();

const avisar = () => { cache = { ...cache }; ouvintes.forEach((f) => f()); };

/** Tarefa ainda sendo salva no Notion (UI otimista): não tem página para ler. */
export const tarefaProvisoria = (id: string) => id.startsWith("temp_");

export function definirChecklist(taskId: string, itens: ItemChecklist[]) {
  cache[taskId] = itens;
  avisar();
}

/** Busca, em uma chamada só, os checklists das tarefas que ainda não estão no cache. */
export async function carregarChecklists(ids: string[], forcar = false): Promise<boolean> {
  const faltam = ids.filter((id) => !tarefaProvisoria(id) && (forcar || (!(id in cache) && !pedidos.has(id))));
  if (!faltam.length) return true;
  faltam.forEach((id) => pedidos.add(id));
  try {
    const { data, error } = await supabase.functions.invoke("notion-tasks", {
      body: { action: "GET_CHECKLISTS", task_ids: faltam },
    });
    if (error || data?.error) return false;
    const listas = (data?.checklists ?? {}) as Record<string, ItemChecklist[]>;
    for (const id of faltam) if (listas[id]) cache[id] = listas[id];
    avisar();
    return faltam.every((id) => listas[id]);
  } finally {
    faltam.forEach((id) => pedidos.delete(id));
  }
}

/** Marca ou desmarca na hora (otimista); volta atrás se o Notion recusar. */
export async function alternarItem(taskId: string, item: ItemChecklist): Promise<boolean> {
  const trocar = (feito: boolean) => {
    cache[taskId] = (cache[taskId] ?? []).map((i) => (i.id === item.id ? { ...i, feito } : i));
    avisar();
  };
  trocar(!item.feito);
  const { data, error } = await supabase.functions.invoke("notion-tasks", {
    body: { action: "SET_CHECKLIST_ITEM", block_id: item.id, checked: !item.feito },
  });
  if (error || data?.error) { trocar(item.feito); return false; }
  return true;
}

const inscrever = (f: () => void) => { ouvintes.add(f); return () => ouvintes.delete(f); };

/** Checklist da tarefa; undefined = ainda não carregado. */
export function useChecklist(taskId: string): ItemChecklist[] | undefined {
  return useSyncExternalStore(inscrever, () => cache[taskId]);
}
