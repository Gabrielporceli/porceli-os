import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { limparRespostas, limparRespostasNicho, type NichoFicha } from "@/features/clients/fichaCampos";

/** Ficha do cliente (tabela `client_fichas`, ainda fora dos tipos gerados). */
export type FichaCliente = Record<string, string | number | null> & {
  id: string;
  client_id: string;
  cpl_maximo: number | null;
  preenchido_por: "agencia" | "cliente" | null;
  respondido_cliente_em: string | null;
  link_token: string | null;
  link_expira_em: string | null;
  updated_at: string;
};

const chave = (clientId: string) => ["ficha-cliente", clientId];

export function useFichaCliente(clientId: string | undefined) {
  return useQuery({
    queryKey: chave(clientId ?? ""),
    enabled: !!clientId,
    queryFn: async () => {
      const { data, error } = await supabase.from("client_fichas" as never).select("*")
        .eq("client_id", clientId!).maybeSingle();
      if (error) throw error;
      return (data ?? null) as FichaCliente | null;
    },
  });
}

/** Os nichos da agência (tabela `nichos`): perguntas próprias de cada mercado e o kit dele. */
export function useNichos() {
  return useQuery({
    queryKey: ["nichos"],
    queryFn: async () => {
      const { data, error } = await supabase.from("nichos" as never)
        .select("slug, nome, descricao, perguntas, analise, conteudo_url").order("nome");
      if (error) throw error;
      return (data ?? []) as unknown as (NichoFicha & { descricao: string | null })[];
    },
    staleTime: 5 * 60_000,
  });
}

/** O nicho escolhido no cadastro do cliente (`clients.nicho`), já com as perguntas. */
export function useNichoDoCliente(clientId: string | undefined) {
  const { data: nichos } = useNichos();
  const q = useQuery({
    queryKey: ["nicho-cliente", clientId ?? ""],
    enabled: !!clientId,
    queryFn: async () => {
      const { data, error } = await supabase.from("clients").select("nicho" as never).eq("id", clientId!).maybeSingle();
      if (error) throw error;
      return ((data as { nicho?: string | null } | null)?.nicho ?? null) as string | null;
    },
  });
  return { slug: q.data ?? null, nicho: nichos?.find((n) => n.slug === q.data) ?? null, isLoading: q.isLoading };
}

/** Troca o nicho do cliente. As respostas do nicho antigo continuam guardadas na ficha. */
export function useDefinirNicho(clientId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (slug: string | null) => {
      const { error } = await supabase.from("clients").update({ nicho: slug } as never).eq("id", clientId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["nicho-cliente", clientId] }),
  });
}

/** Salva as respostas (pela agência). Cria a ficha na primeira vez. */
export function useSalvarFicha(clientId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ respostas, nicho, atuaisNicho }:
      { respostas: Record<string, unknown>; nicho?: NichoFicha | null; atuaisNicho?: unknown }) => {
      const { error } = await supabase.from("client_fichas" as never)
        .upsert({
          client_id: clientId, ...limparRespostas(respostas),
          respostas_nicho: limparRespostasNicho(respostas, nicho, atuaisNicho), preenchido_por: "agencia",
        } as never, { onConflict: "client_id" });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: chave(clientId) }),
  });
}

/** Link único para o dono do negócio responder, válido por 30 dias. */
export function useGerarLinkFicha(clientId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const bytes = crypto.getRandomValues(new Uint8Array(24));
      const token = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
      const expira = new Date(Date.now() + 30 * 86_400_000).toISOString();
      const { error } = await supabase.from("client_fichas" as never)
        .upsert({ client_id: clientId, link_token: token, link_expira_em: expira } as never, { onConflict: "client_id" });
      if (error) throw error;
      return `${window.location.origin}/ficha/${token}`;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: chave(clientId) }),
  });
}
