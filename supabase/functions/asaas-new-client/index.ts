import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL     = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY      = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const ASAAS_KEY        = Deno.env.get("ASAAS_API_KEY") ?? "";
const ASAAS_URL        = "https://api.asaas.com/v3";
const EVO_URL          = Deno.env.get("EVOLUTION_API_URL") ?? "https://api.gabrielporceli.com.br";
const EVO_INSTANCE     = "agencia03";
const EVO_KEY          = "E42F543C93BB-4A59-B3A1-8AA2E506DC00";

const FONTE = "asaas-new-client"

// ── Fila única de WhatsApp ─────────────────────────────────────────────────
// Esta função NÃO fala com a Evolution: só coloca a mensagem em
// whatsapp_outbox, e o worker whatsapp-outbox envia (com intervalo, retentativa
// e segurando enquanto o WhatsApp estiver desconectado). A dedupe_key padrão —
// origem + número + texto + dia — faz uma retentativa do cron (ou uma chamada
// repetida) nunca duplicar a mesma mensagem.
const outboxDb = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "")

async function hashCurto(s: string): Promise<string> {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))
  return Array.from(new Uint8Array(b)).slice(0, 10).map((x) => x.toString(16).padStart(2, "0")).join("")
}

async function enfileirarWhatsApp(
  number: string,
  text: string,
  opts: { dedupe?: string; refTable?: string; refId?: string; expiresAt?: string } = {},
): Promise<{ ok: boolean; id?: string; error?: string }> {
  const dedupe = opts.dedupe ?? `${FONTE}:${number}:${await hashCurto(text)}:${new Date().toISOString().slice(0, 10)}`
  const { data, error } = await outboxDb
    .from("whatsapp_outbox")
    .upsert(
      { number, text, source: FONTE, dedupe_key: dedupe, ref_table: opts.refTable ?? null, ref_id: opts.refId ?? null, expires_at: opts.expiresAt ?? null },
      { onConflict: "dedupe_key", ignoreDuplicates: true },
    )
    .select("id")
    .maybeSingle()
  if (error) return { ok: false, error: `fila: ${error.message}` }
  return { ok: true, id: (data as { id?: string } | null)?.id }
}
const ADMIN_GROUP      = Deno.env.get("ASAAS_ADMIN_GROUP_JID") ?? "120363162167738258@g.us";

// ── Feriados nacionais brasileiros ─────────────────────────────────────────

function getEaster(year: number): Date {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day   = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

function getBrazilianHolidays(year: number): Set<string> {
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const shift = (d: Date, n: number) => { const r = new Date(d); r.setDate(r.getDate() + n); return r; };
  const easter = getEaster(year);
  return new Set([
    `${year}-01-01`, `${year}-04-21`, `${year}-05-01`,
    `${year}-09-07`, `${year}-10-12`, `${year}-11-02`,
    `${year}-11-15`, `${year}-11-20`, `${year}-12-25`,
    iso(shift(easter, -48)), // Segunda de Carnaval
    iso(shift(easter, -47)), // Terça de Carnaval
    iso(shift(easter, -2)),  // Sexta-feira Santa
    iso(shift(easter, 60)),  // Corpus Christi
  ]);
}

function holidaysForRange(startYear: number, endYear: number): Set<string> {
  const all = new Set<string>();
  for (let y = startYear; y <= endYear; y++) {
    for (const h of getBrazilianHolidays(y)) all.add(h);
  }
  return all;
}

function isWeekend(d: Date): boolean { return d.getDay() === 0 || d.getDay() === 6; }
function isHoliday(d: Date, h: Set<string>): boolean { return h.has(d.toISOString().slice(0, 10)); }
function isBusinessDay(d: Date, h: Set<string>): boolean { return !isWeekend(d) && !isHoliday(d, h); }

function prevBusinessDay(d: Date, h: Set<string>): Date {
  const r = new Date(d);
  r.setDate(r.getDate() - 1);
  while (!isBusinessDay(r, h)) r.setDate(r.getDate() - 1);
  return r;
}

function effectiveDueDate(due: Date, h: Set<string>): Date {
  return isBusinessDay(due, h) ? due : prevBusinessDay(due, h);
}

// ── Cálculo de parcelas ────────────────────────────────────────────────────

function clampDay(y: number, m: number, d: number): number {
  return Math.min(d, new Date(y, m + 1, 0).getDate());
}

function calcFirstDueDate(base: Date, payDay: number): Date {
  let y = base.getFullYear(), m = base.getMonth();
  let due = new Date(y, m, clampDay(y, m, payDay));
  if (base > due) {
    m++; if (m > 11) { m = 0; y++; }
    due = new Date(y, m, clampDay(y, m, payDay));
  }
  return due;
}

// ── Asaas helpers ──────────────────────────────────────────────────────────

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

// ── Formatação de telefone ─────────────────────────────────────────────────

function formatPhoneBR(phone: string): string {
  const clean = phone.replace(/\D/g, "");
  if (clean.startsWith("55") && clean.length === 13) return `+${clean}`;
  if (clean.length === 11) return `+55${clean}`;
  if (clean.length === 10) return `+55${clean}`;
  return phone;
}

// O campo mobilePhone do Asaas espera o formato LOCAL (DDD + número, sem
// código de país) — mandar com "55" na frente faz o Asaas truncar/corromper
// o número salvo (bug real: Mayke Arruda ficou com "55659811788" salvo, um
// número que não existe, porque o clients.phone dele tinha os 13 dígitos
// com "55" incluso e foi mandado direto sem normalizar).
function toAsaasLocalPhone(phone: string): string {
  const clean = phone.replace(/\D/g, "");
  if (clean.startsWith("55") && (clean.length === 13 || clean.length === 12)) {
    return clean.slice(2);
  }
  return clean;
}

// ── Evolution API helper ───────────────────────────────────────────────────

// Antes isso só disparava o fetch e nunca conferia a resposta — se o
// Evolution API rejeitasse (instância desconectada, número inválido, rate
// limit), o erro sumia em silêncio e o log ainda registrava "sent". Foi
// exatamente esse ponto cego que fez um cliente não ser avisado de um
// boleto (Mayke Arruda, parcela de R$1000) enquanto o sistema "achava"
// que tinha dado certo.
async function sendWhatsApp(number: string, text: string): Promise<{ ok: boolean; id?: string; error?: string }> {
  return enfileirarWhatsApp(number, text);
}

// ── Supabase log ───────────────────────────────────────────────────────────

async function logNotification(
  supabase: ReturnType<typeof createClient>,
  entry: {
    asaas_customer_id?: string;
    client_name?: string;
    type: string;
    channel: string;
    asaas_payment_id?: string;
    status: string;
    error_message?: string;
    metadata?: Record<string, unknown>;
  }
) {
  await supabase.from("notification_logs").insert(entry);
}

// ── Vínculo boleto ↔ lançamento ────────────────────────────────────────────

type AsaasPay = { id: string; value: number; dueDate: string; installment?: string | null };

/**
 * Liga cada cobrança criada ao lançamento pendente do mesmo cliente, de mesmo
 * valor, com o vencimento mais próximo (até 5 dias — o Asaas pode antecipar
 * por dia útil/feriado). Cada lançamento é usado uma vez; o índice único de
 * asaas_payment_id no banco impede ligar o mesmo boleto a dois lançamentos.
 */
async function ligarLancamentos(
  supabase: ReturnType<typeof createClient>,
  clientId: string,
  criado: AsaasPay,
  installments: number,
  externalRef: string | null,
): Promise<{ ligados: number; semLancamento: string[] }> {
  let boletos: AsaasPay[] = [criado];
  if (installments > 1 && criado.installment) {
    try {
      const lista = await asaasGet(`/payments?installment=${criado.installment}&limit=100`);
      const todos = ((lista.data ?? []) as AsaasPay[]).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      if (todos.length > 0) boletos = todos;
    } catch (e) {
      console.warn("lista do parcelamento:", (e as Error).message);
    }
  }

  const { data: abertos } = await supabase
    .from("financial_entries")
    .select("id, amount, due_date")
    .eq("client_id", clientId)
    .eq("status", "pending")
    .is("asaas_payment_id", null);
  const livres = [...((abertos ?? []) as { id: string; amount: number; due_date: string }[])];

  const dias = (a: string, b: string) => Math.abs(new Date(`${a}T12:00:00`).getTime() - new Date(`${b}T12:00:00`).getTime()) / 86400000;
  let ligados = 0;
  const semLancamento: string[] = [];
  for (const b of boletos) {
    let melhor = -1, melhorDist = Infinity;
    livres.forEach((e, i) => {
      if (Math.abs(Number(e.amount) - Number(b.value)) > 0.01) return;
      const d = dias(e.due_date, b.dueDate);
      if (d <= 5 && d < melhorDist) { melhor = i; melhorDist = d; }
    });
    if (melhor === -1) { semLancamento.push(b.id); continue; }
    const e = livres.splice(melhor, 1)[0];
    const { error } = await supabase.from("financial_entries").update({
      asaas_payment_id: b.id, asaas_link_origin: "criacao", asaas_external_ref: externalRef,
    }).eq("id", e.id).is("asaas_payment_id", null);
    if (error) { console.warn(`vínculo ${b.id}:`, error.message); semLancamento.push(b.id); }
    else ligados++;
  }
  return { ligados, semLancamento };
}

// ── Main handler ───────────────────────────────────────────────────────────

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

  try {
    const body = await req.json().catch(() => ({}));
    const client = body as {
      id?: string;
      company?: string;
      cnpj?: string;
      responsible?: string;
      phone?: string;
      email?: string;
      start_date?: string;
      contract_end?: string;
      payment_day?: number;
      monthly_value?: number;
      single_payment?: boolean;
    };

    // Disparo manual do painel (sem dados reais)
    if (!client.cnpj || !client.company) {
      return new Response(
        JSON.stringify({ success: false, message: "Esta automação é disparada automaticamente ao cadastrar um novo cliente." }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { company, cnpj, responsible, phone, email, start_date, contract_end, payment_day, monthly_value, single_payment } = client;
    const billingType = (body as any).billing_type ?? "BOLETO";
    // Contrato de origem: vira o código gravado nos boletos (externalReference)
    // e permite achar depois todas as cobranças deste contrato no Asaas.
    const contractId = typeof (body as any).contract_id === "string" ? (body as any).contract_id as string : null;
    const externalRef = contractId ? `porceli:contrato:${contractId}` : null;

    // 1. Verifica se cliente já existe no Asaas
    const existing = await asaasGet(`/customers?cpfCnpj=${cnpj}`);
    let asaasCustomerId: string;

    if (existing.totalCount > 0) {
      asaasCustomerId = existing.data[0].id;
    } else {
      // 2. Cria cliente no Asaas
      const created = await asaasPost("/customers", {
        name: company,
        cpfCnpj: cnpj,
        email,
        mobilePhone: phone ? toAsaasLocalPhone(phone) : phone,
        notificationDisabled: true,
      });
      asaasCustomerId = created.id;
    }

    // 3. Calcula parcelas com ajuste de dia útil
    const startDate   = new Date(`${start_date}T00:00:00`);
    const endDate     = new Date(`${contract_end}T00:00:00`);
    const payDay      = Number(payment_day);
    const monthly     = Number(monthly_value);
    const today       = new Date(); today.setHours(0, 0, 0, 0);
    const holidays    = holidaysForRange(startDate.getFullYear(), endDate.getFullYear());

    let installments: number;
    let totalValue: number;
    let firstDueDateISO: string;
    let dueDateWasAdjusted: boolean;

    if (single_payment) {
      // Pagamento único: cobra o valor total de uma vez, na data escolhida
      // (start_date) — não faz sentido "encaixar" no payment_day recorrente
      // do cliente aqui, é uma data explícita.
      const effDue = effectiveDueDate(startDate, holidays);
      installments = 1;
      totalValue = monthly;
      firstDueDateISO = effDue.toISOString().slice(0, 10);
      dueDateWasAdjusted = effDue.getTime() !== startDate.getTime();
    } else {
      const base     = startDate > today ? startDate : today;
      const firstDue = calcFirstDueDate(base, payDay);
      const effDue   = effectiveDueDate(firstDue, holidays);

      // Diferença em meses entre firstDue e (endDate - 1 dia)
      const dayBefore = new Date(endDate); dayBefore.setDate(dayBefore.getDate() - 1);
      let months = (dayBefore.getFullYear() - firstDue.getFullYear()) * 12
                 + (dayBefore.getMonth() - firstDue.getMonth());
      if (dayBefore.getDate() < firstDue.getDate()) months--;
      installments = Math.max(1, months + 1);
      totalValue = monthly * installments;
      firstDueDateISO = effDue.toISOString().slice(0, 10);
      dueDateWasAdjusted = effDue.getTime() !== firstDue.getTime();
    }

    // 4. Cria cobrança no Asaas. `installmentCount` só faz sentido pra 2+
    // parcelas — é o campo que faz o Asaas montar um PARCELAMENTO de
    // verdade. Mandar installmentCount:1 é um caso degenerado que a API
    // aceita (retorna sucesso) mas não gera uma cobrança cobrável normal —
    // foi exatamente isso que aconteceu num contrato de rescisão de 1 mês
    // (nosso log interno registrou "sucesso" mas nada apareceu no Asaas).
    // Pra 1 parcela/pagamento único, usa `value` — cobrança avulsa comum,
    // o mesmo branch que asaas-renegotiation já usa corretamente.
    const paymentBody: Record<string, unknown> = {
      customer: asaasCustomerId,
      billingType,
      dueDate: firstDueDateISO,
      description: single_payment ? "Pagamento único" : "Parcelamento de contrato",
      notificationDisabled: true,
      interest: { value: 1 },
      fine: { value: 2 },
    };
    if (installments > 1) {
      paymentBody.installmentCount = installments;
      paymentBody.totalValue = totalValue;
    } else {
      paymentBody.value = totalValue;
    }
    if (externalRef) paymentBody.externalReference = externalRef;
    const criado = await asaasPost("/payments", paymentBody) as AsaasPay;

    // 4b. Liga cada boleto criado ao lançamento do sistema (asaas_payment_id).
    // O id do Asaas é imutável — é a prova de que o lançamento e o boleto são
    // o mesmo. Os lançamentos já foram gerados pelo CRM antes desta chamada.
    const vinculo = client.id
      ? await ligarLancamentos(supabase, client.id, criado, installments, externalRef)
      : { ligados: 0, semLancamento: [] as string[] };

    // 5. O resumo "Cliente cadastrado" é INTERNO: vai só para o grupo da Porceli Company.
    // Antes ia para o grupo do cliente quando ele tinha um (clients.group_id), e o cliente
    // recebia telefone, valores e o informe da agência (Oka Restô, 30/11/2026). Ao cliente
    // vai só a mensagem de boas-vindas, no número do responsável (passo 8).
    const groupId = ADMIN_GROUP;

    // 6. Formata datas BR
    const fmtDate = (iso: string) => iso.split("-").reverse().join("/");
    const startBR   = fmtDate(start_date!);
    const endBR     = fmtDate(contract_end!);
    const firstBR   = fmtDate(firstDueDateISO);

    // 7. Notifica grupo interno
    const groupMsg =
      `Cliente cadastrado ✅\n` +
      `Empresa: ${company}\n` +
      `Responsável: ${responsible}\n` +
      `Telefone: ${phone}\n` +
      `Início do contrato: ${startBR}\n` +
      `Fim do contrato: ${endBR}\n` +
      (single_payment
        ? `Pagamento único\n`
        : `Nº de parcelas: ${installments}\n` + `Dia do pagamento: ${payDay}\n` + `Valor mensal: R$${monthly.toFixed(2)}\n`) +
      `Valor total: R$${totalValue.toFixed(2)}\n` +
      `Vencimento: ${firstBR}${dueDateWasAdjusted ? " (antecipado — dia útil)" : ""}`;

    const groupSend = await sendWhatsApp(groupId, groupMsg);

    // 8. Mensagem de boas-vindas para o cliente
    let clientSend: { ok: boolean; error?: string } = { ok: true };
    if (phone) {
      const clientMsg =
        `Olá, ${responsible}! 👋\n\n` +
        `Seu cadastro na *Porceli Company* foi realizado com sucesso.\n\n` +
        `*Detalhes do contrato:*\n` +
        `• Vigência: ${startBR} até ${endBR}\n` +
        (single_payment
          ? `• Pagamento único: R$${totalValue.toFixed(2)}\n`
          : `• Parcelas: ${installments}x de R$${monthly.toFixed(2)}\n` + `• Vencimento todo dia ${payDay}\n`) +
        `• Boleto: ${firstBR}\n\n` +
        `Em breve você receberá o link do boleto. Qualquer dúvida, estamos à disposição!`;
      clientSend = await sendWhatsApp(formatPhoneBR(phone), clientMsg);
    }

    // 9. Log de notificações — status reflete a entrega real ao CLIENTE
    // (o grupo interno é só uma cópia, não bloqueia o status; o erro dele
    // ainda vai pro metadata caso também tenha falhado).
    await logNotification(supabase, {
      asaas_customer_id: asaasCustomerId,
      client_name: company,
      type: "new_client",
      channel: "group",
      status: clientSend.ok ? "sent" : "failed",
      error_message: clientSend.ok ? undefined : clientSend.error,
      metadata: { installments, totalValue, firstDueDateISO, groupSendOk: groupSend.ok, groupSendError: groupSend.error },
    });

    // 10. Atualiza last_triggered_at da automação
    await supabase
      .from("automations")
      .update({ last_triggered_at: new Date().toISOString() })
      .eq("jobname", "asaas-novo-cliente");

    return new Response(
      JSON.stringify({
        success: true, asaasCustomerId, installments, totalValue, firstDueDateISO,
        ligados: vinculo.ligados, sem_lancamento: vinculo.semLancamento,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (err: unknown) {
    const e = err as Error;
    console.error("asaas-new-client error:", e.message);
    return new Response(
      JSON.stringify({ success: false, error: e.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
