import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

/**
 * Cobranças avulsas no Asaas (renegociação e contratos com cobranças
 * personalizadas).
 *
 * action:
 *   • "create" (padrão) — cria a cobrança (ou o parcelamento) e devolve TODAS as
 *     cobranças geradas em `payments` (id, vencimento, valor), para o sistema
 *     ligar cada lançamento local ao boleto certo (asaas_payment_id).
 *   • "preview_removal" / "cancel" — recebe `entry_ids` (lançamentos locais da
 *     renegociação). O servidor relê cada lançamento no banco (não confia na
 *     tela) e só remove o boleto do Asaas se TUDO bater:
 *       1. o lançamento tem asaas_payment_id e nenhum outro aponta pro mesmo;
 *       2. o boleto é do MESMO cliente (cliente Asaas do CNPJ do lançamento);
 *       3. mesmo valor (±R$ 0,01) e mesmo vencimento (ou vencimento original);
 *       4. está vencido (OVERDUE, ou PENDING com vencimento até hoje);
 *       5. não está pago nem já removido;
 *       6. código do boleto (externalReference): se o sistema criou a cobrança,
 *          o código gravado no boleto tem que ser o mesmo guardado no
 *          lançamento; um código "porceli:reneg:" sem o mesmo código no
 *          lançamento (= boleto de OUTRO lançamento) bloqueia.
 *     Qualquer divergência → NÃO remove e devolve o motivo. "preview_removal"
 *     só confere (a tela mostra a lista pra aprovação); "cancel" confere de
 *     novo e remove, registrando em asaas_removals (dá pra restaurar no Asaas:
 *     POST /payments/{id}/restore).
 *     Antes, os boletos antigos ficavam abertos e o cliente seguia recebendo
 *     aviso de atraso de dívida já renegociada.
 *   • "preview_contract_removal" / "cancel_contract_payments" — EDIÇÃO de
 *     contrato: o CRM cria um parcelamento novo no Asaas; os boletos FUTUROS
 *     do parcelamento anterior precisam sair, senão ficam duplicados. Acha os
 *     boletos pelo código do contrato (externalReference porceli:contrato:<id>)
 *     e só remove se: mesmo cliente, código do contrato, PENDENTE com
 *     vencimento de hoje em diante, não pago/removido e NÃO ligado a nenhum
 *     lançamento (os boletos novos já nascem ligados — nunca são removidos).
 *     Remove só os ids aprovados na revisão. Contrato antigo (sem código):
 *     nada é encontrado e nada é removido — a tela pede conferência manual.
 *   • "update_due_date" — muda o vencimento de boletos em aberto (`itens`: [{entry_id, due_date}]) no Asaas e
 *     no lançamento, com as travas de alterarVencimento; sem `confirmar: true` só confere.
 *   • "update_value" — muda o VALOR de boletos em aberto (`itens`: [{entry_id, value}]) no Asaas e no
 *     lançamento, com as mesmas travas de alterarVencimento (mesmo cliente, valor, vencimento e código;
 *     não pago nem removido); sem `confirmar: true` só confere. Serve para acertar parcelas de contrato
 *     sem remover e reemitir boleto.
 *   • "status" — só consulta `payment_ids` (não altera nada).
 *
 * Exige usuário logado: a função mexe em cobranças reais.
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const ASAAS_KEY = Deno.env.get("ASAAS_API_KEY") ?? "";
const ASAAS_URL = "https://api.asaas.com/v3";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function asaasGet(path: string) {
  const r = await fetch(`${ASAAS_URL}${path}`, {
    headers: { access_token: ASAAS_KEY },
  });
  if (!r.ok) throw new Error(`Asaas GET ${path}: ${r.status}`);
  return r.json();
}

async function asaasPost(path: string, body: unknown) {
  const r = await fetch(`${ASAAS_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", access_token: ASAAS_KEY },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const txt = await r.text();
    throw new Error(`Asaas POST ${path}: ${r.status} — ${txt}`);
  }
  return r.json();
}

async function asaasDelete(path: string) {
  const r = await fetch(`${ASAAS_URL}${path}`, {
    method: "DELETE",
    headers: { access_token: ASAAS_KEY },
  });
  if (!r.ok) {
    const txt = await r.text();
    throw new Error(`Asaas DELETE ${path}: ${r.status} — ${txt.slice(0, 200)}`);
  }
  return r.json();
}

// O campo mobilePhone do Asaas espera o formato LOCAL (DDD + número, sem
// código de país) — mandar com "55" na frente faz o Asaas truncar/corromper
// o número salvo (ver mesma correção em asaas-new-client).
function toAsaasLocalPhone(phone: string): string {
  const clean = phone.replace(/\D/g, "");
  if (clean.startsWith("55") && (clean.length === 13 || clean.length === 12)) {
    return clean.slice(2);
  }
  return clean;
}

type Pay = {
  id: string; status: string; dueDate: string; originalDueDate?: string; value: number; originalValue?: number | null;
  description?: string; deleted?: boolean; installment?: string | null; customer?: string;
  externalReference?: string | null; billingType?: string;
  interest?: { value?: number } | null; fine?: { value?: number } | null; discount?: Record<string, unknown> | null;
};
const resumo = (p: Pay) => ({
  id: p.id, status: p.status, dueDate: p.dueDate, value: p.value, description: p.description ?? null,
  deleted: !!p.deleted, externalReference: p.externalReference ?? null,
});

const db = createClient(SUPABASE_URL, SERVICE_KEY);

/** null = não autorizado; "service" = chamada interna; senão o id do usuário. */
async function quemChama(req: Request): Promise<string | null> {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  if (SERVICE_KEY && token === SERVICE_KEY) return "service";
  const { data, error } = await db.auth.getUser(token);
  return !error && data?.user ? data.user.id : null;
}

const hojeBRT = () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);

type Checagem = {
  entry_id: string;
  payment_id: string | null;
  ok: boolean;
  motivo?: string;
  value?: number;
  dueDate?: string;
  description?: string | null;
  client_id?: string;
  /** criacao_conferida = o código do boleto bate com o do lançamento (prova mais forte) */
  origem?: "criacao_conferida" | "conciliacao" | "desconhecida";
};

type Entrada = {
  id: string; client_id: string; amount: number; due_date: string;
  asaas_payment_id: string | null; asaas_link_origin: string | null; asaas_external_ref: string | null;
  clients: { cnpj: string | null } | null;
};

/** Confere, um a um, se o boleto ligado a cada lançamento pode ser removido. */
async function conferir(entryIds: string[], userId: string): Promise<Checagem[]> {
  let q = db.from("financial_entries")
    .select("id, client_id, user_id, amount, due_date, asaas_payment_id, asaas_link_origin, asaas_external_ref, clients(cnpj)")
    .in("id", entryIds);
  if (userId !== "service") q = q.eq("user_id", userId);
  const { data: entries, error } = await q;
  if (error) throw new Error(`lançamentos: ${error.message}`);

  const customerPorCnpj = new Map<string, string | null>();
  const out: Checagem[] = [];
  for (const id of entryIds) {
    const e = ((entries ?? []) as unknown as Entrada[]).find((x) => x.id === id);
    if (!e) { out.push({ entry_id: id, payment_id: null, ok: false, motivo: "lançamento não encontrado" }); continue; }
    const pid = e.asaas_payment_id;
    const base = { entry_id: id, payment_id: pid, client_id: e.client_id };
    if (!pid) { out.push({ ...base, ok: false, motivo: "lançamento sem vínculo com o Asaas" }); continue; }

    // 1. ninguém mais aponta pro mesmo boleto
    const { count } = await db.from("financial_entries").select("id", { count: "exact", head: true })
      .eq("asaas_payment_id", pid).neq("id", id);
    if ((count ?? 0) > 0) { out.push({ ...base, ok: false, motivo: "outro lançamento aponta para o mesmo boleto" }); continue; }

    let p: Pay;
    try { p = (await asaasGet(`/payments/${pid}`)) as Pay; }
    catch (err) { out.push({ ...base, ok: false, motivo: `não achei o boleto no Asaas (${(err as Error).message})` }); continue; }
    const det = { value: p.value, dueDate: p.dueDate, description: p.description ?? null };

    // 2. mesmo cliente
    const cnpj = (e.clients?.cnpj ?? "").replace(/\D/g, "");
    if (!cnpj) { out.push({ ...base, ...det, ok: false, motivo: "cliente sem CNPJ — não dá para confirmar o dono do boleto" }); continue; }
    if (!customerPorCnpj.has(cnpj)) {
      const c = await asaasGet(`/customers?cpfCnpj=${cnpj}`);
      customerPorCnpj.set(cnpj, c.totalCount > 0 ? c.data[0].id : null);
    }
    if (!p.customer || p.customer !== customerPorCnpj.get(cnpj)) {
      out.push({ ...base, ...det, ok: false, motivo: "o boleto é de OUTRO cliente no Asaas" }); continue;
    }

    // 3. mesmo valor e vencimento
    const valorOk = [p.value, p.originalValue].some((v) => v != null && Math.abs(Number(v) - Number(e.amount)) <= 0.01);
    if (!valorOk) {
      out.push({ ...base, ...det, ok: false, motivo: `valor diferente (sistema R$ ${Number(e.amount).toFixed(2)}, Asaas R$ ${Number(p.value).toFixed(2)})` });
      continue;
    }
    if (p.dueDate !== e.due_date && p.originalDueDate !== e.due_date) {
      out.push({ ...base, ...det, ok: false, motivo: `vencimento diferente (sistema ${e.due_date}, Asaas ${p.dueDate})` });
      continue;
    }

    // 6. código gravado no boleto (externalReference)
    const refBoleto = p.externalReference ?? null;
    let origem: Checagem["origem"] = e.asaas_link_origin === "conciliacao" ? "conciliacao" : "desconhecida";
    if (e.asaas_external_ref) {
      if (refBoleto !== e.asaas_external_ref) {
        out.push({ ...base, ...det, ok: false, motivo: "o código do boleto no Asaas não é o que o sistema criou para este lançamento" });
        continue;
      }
      origem = "criacao_conferida";
    } else if (refBoleto && refBoleto.startsWith("porceli:reneg:")) {
      // Toda cobrança de renegociação guarda o código no lançamento — se este
      // lançamento não tem, o boleto pertence a OUTRO lançamento.
      out.push({ ...base, ...det, ok: false, motivo: "boleto criado pelo sistema para OUTRO lançamento" });
      continue;
    }
    const comOrigem = { ...det, origem };

    // 4/5. situação
    if (p.deleted) { out.push({ ...base, ...comOrigem, ok: false, motivo: "já removido no Asaas" }); continue; }
    if (p.status === "OVERDUE" || (p.status === "PENDING" && p.dueDate <= hojeBRT())) {
      out.push({ ...base, ...comOrigem, ok: true });
    } else if (["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"].includes(p.status)) {
      out.push({ ...base, ...comOrigem, ok: false, motivo: "já está PAGO no Asaas" });
    } else {
      out.push({ ...base, ...comOrigem, ok: false, motivo: `situação ${p.status} — só boleto vencido é removido` });
    }
  }
  return out;
}

/**
 * Muda o vencimento de UM boleto em aberto, no Asaas e no lançamento, com as mesmas travas da remoção:
 * lançamento pendente e ligado ao boleto (nenhum outro aponta para ele), boleto do MESMO cliente, mesmo valor e
 * vencimento que o sistema tem, mesmo código (externalReference) quando o sistema criou, não pago nem removido.
 * `confirmar` falso só confere e mostra o que vai mudar.
 */
async function alterarVencimento(entryId: string, novo: string, confirmar: boolean, quem: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(novo) || isNaN(Date.parse(novo))) return { ok: false, motivo: "data nova inválida (AAAA-MM-DD)" };
  if (novo < hojeBRT()) return { ok: false, motivo: "a data nova já passou" };
  return alterarBoleto(entryId, { dueDate: novo }, confirmar, quem);
}

async function alterarValor(entryId: string, valor: number, confirmar: boolean, quem: string) {
  if (!(Number(valor) > 0)) return { entry_id: entryId, ok: false, motivo: "valor novo inválido" };
  return alterarBoleto(entryId, { value: Math.round(Number(valor) * 100) / 100 }, confirmar, quem);
}

const FORMAS = ["UNDEFINED", "BOLETO", "PIX", "CREDIT_CARD"];

/** Forma de pagamento: UNDEFINED = o cliente escolhe na fatura (Pix, boleto ou cartão). */
async function alterarForma(entryId: string, forma: string, confirmar: boolean, quem: string) {
  if (!FORMAS.includes(forma)) return { entry_id: entryId, ok: false, motivo: `forma inválida (use ${FORMAS.join(", ")})` };
  return alterarBoleto(entryId, { billingType: forma }, confirmar, quem);
}

/**
 * Troca a forma de uma cobrança que o Asaas não deixa mudar (parcela de parcelamento): cria uma cobrança AVULSA
 * nova com a forma pedida, mesmo cliente, valor, vencimento, descrição, juros/multa e código, liga o lançamento
 * a ela e só então remove a antiga (com registro em asaas_removals). Se criar falhar, nada muda.
 */
async function reemitirForma(entryId: string, forma: string, confirmar: boolean, quem: string) {
  if (!["BOLETO", "PIX", "CREDIT_CARD", "UNDEFINED"].includes(forma)) return { entry_id: entryId, ok: false, motivo: "forma inválida" };
  return alterarBoleto(entryId, { reemitir: forma }, confirmar, quem);
}

/**
 * Baixa de cobrança paga POR FORA do Asaas (Pix direto, dinheiro): confirma o recebimento no Asaas
 * ("recebida em dinheiro", sem avisar o cliente) em vez de remover, e marca o lançamento como pago.
 * O boleto fica no histórico do Asaas e a conciliação reconhece RECEIVED_IN_CASH.
 */
async function receberPorFora(entryId: string, data: string, confirmar: boolean, quem: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || isNaN(Date.parse(data))) return { entry_id: entryId, ok: false, motivo: "data do pagamento inválida (AAAA-MM-DD)" };
  if (data > hojeBRT()) return { entry_id: entryId, ok: false, motivo: "a data do pagamento está no futuro" };
  return alterarBoleto(entryId, { recebidoEm: data }, confirmar, quem);
}

/** Muda vencimento, valor e/ou forma de um boleto em aberto, ou dá baixa dele, no Asaas e no lançamento. */
async function alterarBoleto(
  entryId: string,
  mudanca: { dueDate?: string; value?: number; billingType?: string; recebidoEm?: string; reemitir?: string },
  confirmar: boolean,
  quem: string,
) {
  const novo = mudanca.dueDate;

  let q = db.from("financial_entries")
    .select("id, client_id, user_id, amount, due_date, status, asaas_payment_id, asaas_external_ref, clients(cnpj)")
    .eq("id", entryId);
  if (quem !== "service") q = q.eq("user_id", quem);
  const { data } = await q.maybeSingle();
  const e = data as unknown as (Entrada & { status: string }) | null;
  if (!e) return { ok: false, motivo: "lançamento não encontrado" };
  const base = {
    entry_id: e.id, payment_id: e.asaas_payment_id, vencimento_atual: e.due_date,
    ...(novo ? { vencimento_novo: novo } : {}),
    ...(mudanca.value !== undefined ? { valor_atual: Number(e.amount), valor_novo: mudanca.value } : {}),
    ...(mudanca.billingType ? { forma_nova: mudanca.billingType } : {}),
    ...(mudanca.recebidoEm ? { pago_em: mudanca.recebidoEm } : {}),
    ...(mudanca.reemitir ? { forma_nova: mudanca.reemitir, reemitir: true } : {}),
  };
  if (e.status === "paid") return { ...base, ok: false, motivo: "lançamento já está pago" };
  if (!e.asaas_payment_id) return { ...base, ok: false, motivo: "lançamento sem boleto no Asaas" };

  const { count } = await db.from("financial_entries").select("id", { count: "exact", head: true })
    .eq("asaas_payment_id", e.asaas_payment_id).neq("id", e.id);
  if ((count ?? 0) > 0) return { ...base, ok: false, motivo: "outro lançamento aponta para o mesmo boleto" };

  const p = (await asaasGet(`/payments/${e.asaas_payment_id}`)) as Pay;
  const cnpj = (e.clients?.cnpj ?? "").replace(/\D/g, "");
  if (!cnpj) return { ...base, ok: false, motivo: "cliente sem CNPJ — não dá para confirmar o dono do boleto" };
  const c = await asaasGet(`/customers?cpfCnpj=${cnpj}`);
  if (!p.customer || p.customer !== (c.totalCount > 0 ? c.data[0].id : null)) return { ...base, ok: false, motivo: "o boleto é de OUTRO cliente no Asaas" };
  if (![p.value, p.originalValue].some((v) => v != null && Math.abs(Number(v) - Number(e.amount)) <= 0.01)) {
    return { ...base, ok: false, motivo: `valor diferente (sistema R$ ${Number(e.amount).toFixed(2)}, Asaas R$ ${Number(p.value).toFixed(2)})` };
  }
  if (p.dueDate !== e.due_date && p.originalDueDate !== e.due_date) return { ...base, ok: false, motivo: `vencimento diferente (sistema ${e.due_date}, Asaas ${p.dueDate})` };
  if (e.asaas_external_ref && p.externalReference !== e.asaas_external_ref) return { ...base, ok: false, motivo: "o código do boleto no Asaas não é o que o sistema criou para este lançamento" };
  if (p.deleted) return { ...base, ok: false, motivo: "boleto removido no Asaas" };
  if (!["PENDING", "OVERDUE"].includes(p.status)) return { ...base, ok: false, motivo: `situação ${p.status} — só boleto em aberto pode mudar` };
  // Valor só em boleto que ainda não venceu: vencido já tem juros/multa correndo no Asaas.
  if (mudanca.value !== undefined && p.status !== "PENDING") return { ...base, ok: false, motivo: "boleto vencido — o valor não muda por aqui" };
  if (!confirmar) return { ...base, ok: true, valor: p.value, situacao: p.status, forma_atual: p.billingType ?? null };

  if (mudanca.reemitir) {
    if (p.status !== "PENDING") return { ...base, ok: false, motivo: "só cobrança ainda não vencida é reemitida" };
    const corpo: Record<string, unknown> = {
      customer: p.customer, billingType: mudanca.reemitir, dueDate: p.dueDate, value: p.value,
      description: p.description ?? undefined,
      externalReference: (e.asaas_external_ref ?? p.externalReference ?? undefined),
    };
    if (p.interest?.value) corpo.interest = { value: p.interest.value };
    if (p.fine?.value) corpo.fine = { value: p.fine.value };
    const nova = (await asaasPost("/payments", corpo)) as Pay;
    if (!nova?.id) return { ...base, ok: false, motivo: "o Asaas não criou a cobrança nova" };
    const { error } = await db.from("financial_entries")
      .update({ asaas_payment_id: nova.id, asaas_link_origin: "criacao", updated_at: new Date().toISOString() }).eq("id", e.id);
    if (error) return { ...base, ok: false, motivo: `cobrança nova ${nova.id} criada, mas o lançamento não foi ligado: ${error.message} (a antiga NÃO foi removida)` };
    try {
      await asaasDelete(`/payments/${p.id}`);
      await db.from("asaas_removals").insert({
        entry_id: e.id, client_id: e.client_id, asaas_payment_id: p.id, value: p.value, due_date: p.dueDate,
        description: p.description ?? null, motivo: `troca de forma de pagamento (${p.billingType} → ${mudanca.reemitir})`,
        removed_by: quem === "service" ? null : quem,
      });
    } catch (err) {
      return { ...base, ok: false, nova: nova.id, motivo: `nova criada e ligada, mas a antiga ${p.id} não saiu: ${(err as Error).message}` };
    }
    return { ...base, ok: true, alterado: true, nova: nova.id, forma: nova.billingType, link: (nova as Pay & { invoiceUrl?: string }).invoiceUrl ?? null };
  }

  if (mudanca.recebidoEm) {
    const r = (await asaasPost(`/payments/${p.id}/receiveInCash`, {
      paymentDate: mudanca.recebidoEm, value: p.value, notifyCustomer: false,
    })) as Pay;
    if (r.status !== "RECEIVED_IN_CASH") return { ...base, ok: false, motivo: `o Asaas não confirmou o recebimento (ficou ${r.status})` };
    const { error } = await db.from("financial_entries")
      .update({ status: "paid", paid_date: mudanca.recebidoEm, updated_at: new Date().toISOString() }).eq("id", e.id);
    if (error) return { ...base, ok: false, motivo: `baixa feita no Asaas, mas o lançamento não: ${error.message}` };
    return { ...base, ok: true, alterado: true, situacao: r.status };
  }

  const corpo: Record<string, unknown> = {};
  if (novo) corpo.dueDate = novo;
  if (mudanca.value !== undefined) corpo.value = mudanca.value;
  if (mudanca.billingType) corpo.billingType = mudanca.billingType;
  const atualizado = (await asaasPost(`/payments/${p.id}`, corpo)) as Pay;
  if (novo && atualizado.dueDate !== novo) return { ...base, ok: false, motivo: `o Asaas não aceitou a data (ficou ${atualizado.dueDate})` };
  if (mudanca.value !== undefined && Math.abs(Number(atualizado.value) - mudanca.value) > 0.01) {
    return { ...base, ok: false, motivo: `o Asaas não aceitou o valor (ficou R$ ${Number(atualizado.value).toFixed(2)})` };
  }
  if (mudanca.billingType && atualizado.billingType !== mudanca.billingType) {
    return { ...base, ok: false, motivo: `o Asaas não aceitou a forma (ficou ${atualizado.billingType})` };
  }
  const upd: Record<string, unknown> = { status: "pending" };
  if (novo) upd.due_date = novo;
  if (mudanca.value !== undefined) upd.amount = mudanca.value;
  const { error } = await db.from("financial_entries").update(upd).eq("id", e.id);
  if (error) return { ...base, ok: false, motivo: `boleto mudou no Asaas, mas o lançamento não: ${error.message}` };
  return { ...base, ok: true, alterado: true, valor: atualizado.value, vencimento: atualizado.dueDate, forma: atualizado.billingType ?? null };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const quem = await quemChama(req);
    if (!quem) return json({ success: false, error: "Não autorizado" }, 401);

    const body = await req.json();
    const action = (body?.action ?? "create") as
      "create" | "preview_removal" | "cancel" | "status" | "preview_contract_removal" | "cancel_contract_payments" | "update_due_date" | "update_value"
      | "update_billing_type" | "receive_in_cash" | "reissue_billing_type";

    if (action === "reissue_billing_type") {
      const itens = (Array.isArray(body?.itens) ? body.itens : []) as { entry_id?: string; billing_type?: string }[];
      if (itens.length === 0) return json({ success: false, error: "itens vazio" }, 400);
      const resultados = [];
      for (const it of itens) {
        try { resultados.push(await reemitirForma(String(it.entry_id ?? ""), String(it.billing_type ?? ""), body?.confirmar === true, quem)); }
        catch (e) { resultados.push({ entry_id: it.entry_id, ok: false, motivo: (e as Error).message }); }
      }
      return json({ success: resultados.every((r) => r.ok), resultados });
    }

    // ── Forma de pagamento / baixa de cobrança paga por fora ─────────────
    if (action === "update_billing_type" || action === "receive_in_cash") {
      const itens = (Array.isArray(body?.itens) ? body.itens : []) as { entry_id?: string; billing_type?: string; payment_date?: string }[];
      if (itens.length === 0) return json({ success: false, error: "itens vazio" }, 400);
      const resultados = [];
      for (const it of itens) {
        try {
          resultados.push(action === "update_billing_type"
            ? await alterarForma(String(it.entry_id ?? ""), String(it.billing_type ?? ""), body?.confirmar === true, quem)
            : await receberPorFora(String(it.entry_id ?? ""), String(it.payment_date ?? hojeBRT()), body?.confirmar === true, quem));
        } catch (e) { resultados.push({ entry_id: it.entry_id, ok: false, motivo: (e as Error).message }); }
      }
      return json({ success: resultados.every((r) => r.ok), resultados });
    }

    // ── Mudar vencimento de boletos em aberto ─────────────────────────────
    if (action === "update_due_date") {
      const itens = (Array.isArray(body?.itens) ? body.itens : []) as { entry_id?: string; due_date?: string }[];
      if (itens.length === 0) return json({ success: false, error: "itens vazio ([{entry_id, due_date}])" }, 400);
      const resultados = [];
      for (const it of itens) {
        try { resultados.push(await alterarVencimento(String(it.entry_id ?? ""), String(it.due_date ?? ""), body?.confirmar === true, quem)); }
        catch (e) { resultados.push({ entry_id: it.entry_id, ok: false, motivo: (e as Error).message }); }
      }
      return json({ success: resultados.every((r) => r.ok), resultados });
    }

    // ── Mudar valor de boletos em aberto ──────────────────────────────────
    if (action === "update_value") {
      const itens = (Array.isArray(body?.itens) ? body.itens : []) as { entry_id?: string; value?: number }[];
      if (itens.length === 0) return json({ success: false, error: "itens vazio ([{entry_id, value}])" }, 400);
      const resultados = [];
      for (const it of itens) {
        try { resultados.push(await alterarValor(String(it.entry_id ?? ""), Number(it.value), body?.confirmar === true, quem)); }
        catch (e) { resultados.push({ entry_id: it.entry_id, ok: false, motivo: (e as Error).message }); }
      }
      return json({ success: resultados.every((r) => r.ok), resultados });
    }

    // ── Só consulta ───────────────────────────────────────────────────────
    if (action === "status") {
      const ids: string[] = Array.isArray(body?.payment_ids) ? body.payment_ids.filter((x: unknown) => typeof x === "string" && x) : [];
      if (ids.length === 0) return json({ success: false, error: "payment_ids vazio" }, 400);
      const resultados: Record<string, unknown>[] = [];
      for (const id of ids) {
        try { resultados.push(resumo((await asaasGet(`/payments/${id}`)) as Pay)); }
        catch (e) { resultados.push({ id, error: (e as Error).message }); }
      }
      return json({ success: true, resultados });
    }

    // ── Edição de contrato: boletos futuros do parcelamento anterior ─────────
    if (action === "preview_contract_removal" || action === "cancel_contract_payments") {
      const contractId = typeof body?.contract_id === "string" ? body.contract_id : "";
      if (!contractId) return json({ success: false, error: "contract_id obrigatório" }, 400);

      let cq = db.from("contracts").select("id, client_id, user_id, clients(cnpj)").eq("id", contractId);
      if (quem !== "service") cq = cq.eq("user_id", quem);
      const { data: ct } = await cq.maybeSingle();
      if (!ct) return json({ success: false, error: "contrato não encontrado" }, 404);
      const cnpj = (((ct as unknown as { clients: { cnpj: string | null } | null }).clients?.cnpj) ?? "").replace(/\D/g, "");
      if (!cnpj) return json({ success: true, boletos: [], aviso: "cliente sem CNPJ" });
      const cust = await asaasGet(`/customers?cpfCnpj=${cnpj}`);
      const customerId = cust.totalCount > 0 ? cust.data[0].id as string : null;
      const ref = `porceli:contrato:${contractId}`;
      const hoje = hojeBRT();

      const avaliar = async (p: Pay) => {
        const det = { payment_id: p.id, value: p.value, dueDate: p.dueDate, description: p.description ?? null };
        if (p.externalReference !== ref) return { ...det, ok: false, motivo: "não é deste contrato" };
        if (!customerId || p.customer !== customerId) return { ...det, ok: false, motivo: "o boleto é de OUTRO cliente no Asaas" };
        if (p.deleted) return { ...det, ok: false, motivo: "já removido no Asaas" };
        if (p.status !== "PENDING") return { ...det, ok: false, motivo: p.status === "OVERDUE" ? "vencido — continua em aberto (dívida)" : `situação ${p.status}` };
        if (p.dueDate < hoje) return { ...det, ok: false, motivo: "vencimento já passou" };
        const { count } = await db.from("financial_entries").select("id", { count: "exact", head: true }).eq("asaas_payment_id", p.id);
        if ((count ?? 0) > 0) return { ...det, ok: false, motivo: "ligado a um lançamento atual do sistema" };
        return { ...det, ok: true };
      };

      if (action === "preview_contract_removal") {
        const lista = await asaasGet(`/payments?externalReference=${encodeURIComponent(ref)}&limit=100`);
        const boletos = [];
        for (const p of ((lista.data ?? []) as Pay[]).sort((a, b) => a.dueDate.localeCompare(b.dueDate))) {
          boletos.push(await avaliar(p));
        }
        return json({ success: true, boletos, sem_codigo: boletos.length === 0 });
      }

      const ids: string[] = Array.isArray(body?.payment_ids) ? body.payment_ids.filter((x: unknown) => typeof x === "string" && x) : [];
      const resultados: Record<string, unknown>[] = [];
      for (const id of ids) {
        try {
          const r = await avaliar((await asaasGet(`/payments/${id}`)) as Pay);
          if (!r.ok) { resultados.push({ ...r, removido: false }); continue; }
          await asaasDelete(`/payments/${id}`);
          await db.from("asaas_removals").insert({
            client_id: (ct as { client_id: string }).client_id, asaas_payment_id: id,
            value: r.value, due_date: r.dueDate, description: r.description,
            motivo: "edição de contrato", removed_by: quem === "service" ? null : quem,
          });
          resultados.push({ ...r, removido: true });
        } catch (e) {
          resultados.push({ payment_id: id, removido: false, erro: (e as Error).message });
        }
      }
      return json({ success: !resultados.some((x) => x.erro), resultados });
    }

    // ── Conferência / remoção dos boletos antigos da renegociação ────────────
    if (action === "preview_removal" || action === "cancel") {
      const entryIds: string[] = Array.isArray(body?.entry_ids) ? body.entry_ids.filter((x: unknown) => typeof x === "string" && x) : [];
      if (entryIds.length === 0) return json({ success: false, error: "entry_ids vazio" }, 400);

      const checagens = await conferir(entryIds, quem);
      if (action === "preview_removal") return json({ success: true, checagens });

      const resultados: (Checagem & { removido: boolean; erro?: string })[] = [];
      for (const c of checagens) {
        if (!c.ok || !c.payment_id) { resultados.push({ ...c, removido: false }); continue; }
        try {
          await asaasDelete(`/payments/${c.payment_id}`);
          await db.from("asaas_removals").insert({
            entry_id: c.entry_id, client_id: c.client_id, asaas_payment_id: c.payment_id,
            value: c.value, due_date: c.dueDate, description: c.description,
            motivo: body?.motivo ?? "renegociação", removed_by: quem === "service" ? null : quem,
          });
          resultados.push({ ...c, removido: true });
        } catch (e) {
          resultados.push({ ...c, removido: false, erro: (e as Error).message });
        }
      }
      return json({ success: !resultados.some((x) => x.erro), resultados });
    }

    // ── Criação ───────────────────────────────────────────────────────────
    const {
      cnpj,
      company_name,
      email,
      phone,
      total_amount,
      due_date,
      installments,
      billing_type,
      description,
      external_reference,
    } = body as {
      cnpj: string;
      company_name: string;
      email?: string;
      phone?: string;
      total_amount: number;
      due_date: string;
      installments: number;
      billing_type: "BOLETO" | "PIX" | "CREDIT_CARD";
      description?: string;
      /** código gravado no boleto (externalReference) — o lançamento guarda o mesmo */
      external_reference?: string;
    };

    // 1. Busca ou cria cliente no Asaas
    const existing = await asaasGet(`/customers?cpfCnpj=${cnpj.replace(/\D/g, "")}`);
    let asaasCustomerId: string;

    if (existing.totalCount > 0) {
      asaasCustomerId = existing.data[0].id;
    } else {
      const created = await asaasPost("/customers", {
        name: company_name,
        cpfCnpj: cnpj.replace(/\D/g, ""),
        email: email ?? undefined,
        mobilePhone: phone ? toAsaasLocalPhone(phone) : undefined,
        notificationDisabled: true,
      });
      asaasCustomerId = created.id;
    }

    // 2. Monta corpo do pagamento
    const paymentBody: Record<string, unknown> = {
      customer: asaasCustomerId,
      billingType: billing_type,
      dueDate: due_date,
      description: description || "Renegociação de pagamentos em atraso",
      notificationDisabled: true,
      interest: { value: 1 },
      fine: { value: 2 },
    };
    if (external_reference) paymentBody.externalReference = String(external_reference).slice(0, 100);

    if (installments > 1) {
      paymentBody.installmentCount = installments;
      paymentBody.totalValue = total_amount;
    } else {
      paymentBody.value = total_amount;
    }

    // 3. Cria cobrança no Asaas
    const payment = (await asaasPost("/payments", paymentBody)) as Pay;

    // 4. Parcelado: o Asaas devolve só a 1ª parcela — busca todas, em ordem.
    let payments: Pay[] = [payment];
    if (installments > 1 && payment.installment) {
      try {
        const lista = await asaasGet(`/payments?installment=${payment.installment}&limit=100`);
        const todas = ((lista.data ?? []) as Pay[]).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
        if (todas.length > 0) payments = todas;
      } catch (e) {
        console.warn("lista do parcelamento:", (e as Error).message);
      }
    }

    return json({ success: true, payment, payments: payments.map(resumo) });

  } catch (err: unknown) {
    const e = err as Error;
    console.error("asaas-renegotiation error:", e.message);
    return json({ success: false, error: e.message }, 500);
  }
});
