import { useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Checklists das tarefas do Notion, compartilhados entre o card do dia (próximo
 * item) e o modal de editar (lista inteira): marcar num lugar aparece no outro.
 *
 * Ler o checklist é uma chamada ao Notion por tarefa, e ela demora. Por isso:
 * - o último checklist lido fica guardado no aparelho e aparece na hora;
 * - o Calendário busca os do mês assim que carrega, antes de alguém abrir o dia;
 * - cada tarefa é relida uma vez por sessão, em segundo plano, para pegar o que
 *   mudou no Notion.
 */
export type ItemChecklist = { id: string; texto: string; feito: boolean };

const CHAVE = "porceli:checklists:v1";
/** Teto do GET_CHECKLISTS por chamada (a função corta em 40). */
const LOTE = 40;

function lerGuardado(): Record<string, ItemChecklist[]> {
  try {
    const bruto = localStorage.getItem(CHAVE);
    const dados = bruto ? JSON.parse(bruto) : null;
    return dados && typeof dados === "object" ? dados : {};
  } catch {
    return {};
  }
}

let cache: Record<string, ItemChecklist[]> = typeof localStorage === "undefined" ? {} : lerGuardado();
/** Tarefas já relidas no Notion nesta sessão. */
const frescos = new Set<string>();
const pedidos = new Set<string>();
const ouvintes = new Set<() => void>();

let gravacao: ReturnType<typeof setTimeout> | null = null;
function guardar() {
  if (gravacao) clearTimeout(gravacao);
  gravacao = setTimeout(() => {
    try { localStorage.setItem(CHAVE, JSON.stringify(cache)); } catch { /* cheio ou bloqueado: segue só em memória */ }
  }, 500);
}

const avisar = () => { cache = { ...cache }; ouvintes.forEach((f) => f()); guardar(); };

/** Tarefa ainda sendo salva no Notion (UI otimista): não tem página para ler. */
export const tarefaProvisoria = (id: string) => id.startsWith("temp_");

export function definirChecklist(taskId: string, itens: ItemChecklist[]) {
  cache[taskId] = itens;
  frescos.add(taskId);
  avisar();
}

/**
 * Busca no Notion os checklists que ainda não foram relidos nesta sessão (ou
 * todos, com `forcar`). O que já está guardado continua na tela enquanto isso.
 */
export async function carregarChecklists(ids: string[], forcar = false): Promise<boolean> {
  const faltam = [...new Set(ids)].filter((id) => !tarefaProvisoria(id) && !pedidos.has(id) && (forcar || !frescos.has(id)));
  if (!faltam.length) return true;
  faltam.forEach((id) => pedidos.add(id));
  try {
    const lotes: string[][] = [];
    for (let i = 0; i < faltam.length; i += LOTE) lotes.push(faltam.slice(i, i + LOTE));
    let tudo = true;
    for (const lote of lotes) {
      const { data, error } = await supabase.functions.invoke("notion-tasks", {
        body: { action: "GET_CHECKLISTS", task_ids: lote },
      });
      if (error || data?.error) { tudo = false; continue; }
      const listas = (data?.checklists ?? {}) as Record<string, ItemChecklist[]>;
      for (const id of lote) {
        if (listas[id]) { cache[id] = listas[id]; frescos.add(id); } else tudo = false;
      }
      avisar();
    }
    return tudo;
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

/** Troca o texto na hora; volta se o Notion recusar. */
export async function editarTexto(taskId: string, item: ItemChecklist, texto: string): Promise<boolean> {
  const novo = texto.trim();
  if (!novo || novo === item.texto) return true;
  const trocar = (t: string) => {
    cache[taskId] = (cache[taskId] ?? []).map((i) => (i.id === item.id ? { ...i, texto: t } : i));
    avisar();
  };
  trocar(novo);
  const { data, error } = await supabase.functions.invoke("notion-tasks", {
    body: { action: "UPDATE_CHECKLIST_TEXT", block_id: item.id, texto: novo },
  });
  if (error || data?.error) { trocar(item.texto); return false; }
  return true;
}

/** Tira o item da lista na hora; volta se o Notion recusar. */
export async function removerItem(taskId: string, item: ItemChecklist): Promise<boolean> {
  const antes = cache[taskId] ?? [];
  cache[taskId] = antes.filter((i) => i.id !== item.id);
  avisar();
  const { data, error } = await supabase.functions.invoke("notion-tasks", {
    body: { action: "DELETE_CHECKLIST_ITEM", block_id: item.id },
  });
  if (error || data?.error) { cache[taskId] = antes; avisar(); return false; }
  return true;
}

/** Mostra a ordem nova na hora (durante o arrasto), sem gravar. */
export function mostrarOrdem(taskId: string, itens: ItemChecklist[]) {
  cache[taskId] = itens;
  avisar();
}

/**
 * Grava a ordem atual no Notion. Ele recria os itens, então os ids mudam: a lista
 * que volta substitui a da tela. Se falhar, volta à ordem de antes.
 */
export async function gravarOrdem(taskId: string, antes: ItemChecklist[]): Promise<boolean> {
  const atual = cache[taskId] ?? [];
  if (atual.map((i) => i.id).join() === antes.map((i) => i.id).join()) return true;
  const { data, error } = await supabase.functions.invoke("notion-tasks", {
    body: { action: "REORDER_CHECKLIST", task_id: taskId, ordem: atual.map((i) => i.id) },
  });
  if (error || data?.error || !Array.isArray(data?.itens)) { cache[taskId] = antes; avisar(); return false; }
  cache[taskId] = data.itens as ItemChecklist[];
  avisar();
  return true;
}

const inscrever = (f: () => void) => { ouvintes.add(f); return () => ouvintes.delete(f); };

/** Checklist da tarefa; undefined = ainda não carregado. */
export function useChecklist(taskId: string): ItemChecklist[] | undefined {
  return useSyncExternalStore(inscrever, () => cache[taskId]);
}
