import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LiquidGlassButton } from "@/components/ui/liquid-glass-button";
import { useScrollLock } from "@/hooks/useScrollLock";
import {
  achatarFicha, blocosDoModelo, CAMPOS_FICHA, camposDoNicho, cplMaximo, custoMaximoPorAssinante, ltv, margemAposFixo,
  margemPelosCustos, permanenciaMeses, simNaoDaResposta, type CampoFicha,
} from "@/features/clients/fichaCampos";
import { useFichaCliente, useNichoDoCliente, useSalvarFicha } from "@/hooks/useFichaCliente";

const campo =
  "bg-white/[0.03] border-white/[0.05] focus:border-white/40 text-white placeholder:text-white/20 rounded-xl transition-all";

const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Valor guardado → texto do campo (número em vírgula, como se digita). */
function paraTexto(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return String(v).replace(".", ",");
  return String(v);
}

/**
 * Ficha do cliente, preenchida pela agência. As mesmas perguntas do link que o
 * dono do negócio responde (src/features/clients/fichaCampos.ts).
 */
export function FichaClienteModal({
  clientId, empresa, open, onClose,
}: { clientId: string; empresa: string; open: boolean; onClose: () => void }) {
  useScrollLock(open);
  const { data: ficha } = useFichaCliente(open ? clientId : undefined);
  const { nicho } = useNichoDoCliente(open ? clientId : undefined);
  const salvar = useSalvarFicha(clientId);
  const [valores, setValores] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    const inicial: Record<string, string> = {};
    const f = achatarFicha(ficha);
    for (const c of [...CAMPOS_FICHA, ...camposDoNicho(nicho)]) inicial[c.chave] = paraTexto(f[c.chave]);
    setValores(inicial);
  }, [open, ficha, nicho]);

  const cpl = cplMaximo(valores);
  const valorDoCliente = ltv(valores);
  const margemCustos = margemPelosCustos(valores);
  const margemFixo = margemAposFixo(valores);
  const tetoAssinante = custoMaximoPorAssinante(valores);
  const permanencia = permanenciaMeses(valores);
  const pct = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await salvar.mutateAsync({ respostas: valores, nicho, atuaisNicho: ficha?.respostas_nicho });
      toast.success("Ficha salva.");
      onClose();
    } catch (err) {
      toast.error(`Não consegui salvar: ${(err as Error).message}`);
    }
  };

  const entrada = (c: CampoFicha) => {
    const comum = {
      id: `ficha-${c.chave}`,
      value: valores[c.chave] ?? "",
      placeholder: c.exemplo,
      onChange: (ev: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setValores((v) => ({ ...v, [c.chave]: ev.target.value })),
    };
    if (c.tipo === "escolha") {
      return (
        <Select value={valores[c.chave] || undefined} onValueChange={(v) => setValores((x) => ({ ...x, [c.chave]: v }))}>
          <SelectTrigger id={comum.id} className="bg-white/[0.03] border-white/[0.05] h-11 rounded-xl text-white/80 font-medium">
            <SelectValue placeholder="Escolha o modelo para ver as perguntas certas" />
          </SelectTrigger>
          <SelectContent>
            {c.opcoes?.map((o) => <SelectItem key={o.valor} value={o.valor}>{o.rotulo}</SelectItem>)}
          </SelectContent>
        </Select>
      );
    }
    if (c.tipo === "simnao") {
      const sim = simNaoDaResposta(valores[c.chave]) === true;
      return (
        <div className="flex items-center gap-3 rounded-xl bg-white/[0.03] px-4 py-3 text-sm text-white/70">
          <Switch id={`${comum.id}`} checked={sim}
            onCheckedChange={(v) => setValores((x) => ({ ...x, [c.chave]: v ? "sim" : "não" }))} />
          {sim ? "Sim, pode usar" : "Não autorizado"}
        </div>
      );
    }
    return c.tipo === "longo"
      ? <Textarea {...comum} rows={2} className={`${campo} resize-none`} />
      : <Input {...comum} inputMode={c.tipo === "texto" ? undefined : "decimal"} className={`${campo} h-11`} />;
  };

  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="text-white max-w-3xl h-[85vh] !overflow-hidden"
        chip={<DialogTitle className="truncate font-semibold tracking-tight">Ficha · {empresa}</DialogTitle>}
      >
        <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto">
          <form id="ficha-cliente-form" onSubmit={enviar} className="p-6 space-y-8">
            {ficha?.preenchido_por === "cliente" && ficha.respondido_cliente_em && (
              <p className="rounded-2xl bg-white/[0.04] p-4 text-xs text-white/50">
                Respondida pelo cliente em {new Date(ficha.respondido_cliente_em).toLocaleDateString("pt-BR")}.
              </p>
            )}
            {!nicho && (
              <p className="rounded-2xl bg-white/[0.04] p-4 text-xs text-white/50">
                Sem nicho no cadastro: escolha o nicho no cartão da ficha para aparecerem as perguntas do mercado dele.
              </p>
            )}
            {blocosDoModelo(valores.modelo_negocio, nicho).map((b) => (
              <div key={b.titulo} className="space-y-5">
                <h3 className="text-[11px] font-black text-white/40 uppercase tracking-[0.2em] border-b border-white/[0.05] pb-2">{b.titulo}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {b.campos.map((c) => (
                    <div key={c.chave} className={`space-y-2 ${c.tipo === "longo" || c.tipo === "escolha" ? "md:col-span-2" : ""}`}>
                      <Label htmlFor={`ficha-${c.chave}`} className="text-white">{c.rotulo}</Label>
                      <p className="text-[11px] text-white/35">{c.pergunta}</p>
                      {entrada(c)}
                    </div>
                  ))}
                </div>
                {b.titulo === "Custos de cada venda" && (
                  <p className="text-xs text-white/50">
                    Margem bruta (100 − custos de cada venda):{" "}
                    <span className="font-bold text-white">{margemCustos !== null ? pct(margemCustos) : "preencha os custos"}</span>
                  </p>
                )}
                {b.titulo === "Custos fixos" && (
                  <p className="text-xs text-white/50">
                    Margem depois do custo fixo (margem bruta − custo fixo ÷ faturamento):{" "}
                    <span className={`font-bold ${margemFixo !== null && margemFixo <= 0 ? "text-red-300" : "text-white"}`}>
                      {margemFixo !== null ? pct(margemFixo) : "preencha a margem, o custo fixo e o faturamento"}
                    </span>
                    {margemFixo !== null && margemFixo <= 0 && " · o custo fixo come toda a margem: o negócio não se paga nem sem anúncio"}
                  </p>
                )}
                {b.titulo === "Números" && (
                  <p className="text-xs text-white/50">
                    CPL máximo (ticket × margem × conversão):{" "}
                    <span className="font-bold text-white">{cpl !== null ? reais(cpl) : "preencha os três números"}</span>
                  </p>
                )}
                {b.titulo === "Assinatura" && (
                  <p className="text-xs text-white/50">
                    Permanência média (100 ÷ cancelamento):{" "}
                    <span className="font-bold text-white">{permanencia !== null ? `${permanencia.toLocaleString("pt-BR")} meses` : "preencha o cancelamento"}</span>
                    {" · "}Custo máximo de anúncio por cliente novo (mensalidade × margem × meses − ativação):{" "}
                    <span className={`font-bold ${tetoAssinante !== null && tetoAssinante <= 0 ? "text-red-300" : "text-white"}`}>
                      {tetoAssinante !== null ? reais(tetoAssinante) : "preencha o ticket, a margem e a meta de payback"}
                    </span>
                    {tetoAssinante !== null && tetoAssinante <= 0 && " · nem sem anúncio o cliente se paga nessa meta"}
                  </p>
                )}
                {b.titulo === "Recompra" && (
                  <p className="text-xs text-white/50">
                    LTV (ticket × compras por cliente):{" "}
                    <span className="font-bold text-white">{valorDoCliente !== null ? reais(valorDoCliente) : "preencha o ticket e as compras por cliente"}</span>
                  </p>
                )}
              </div>
            ))}
          </form>
        </div>

        <div className="flex items-center justify-end gap-6 p-6 border-t border-white/[0.05] shrink-0">
          <motion.div>
            <button type="button" onClick={onClose} className="acao-texto">Cancelar</button>
          </motion.div>
          <motion.div>
            <LiquidGlassButton tint="primary" type="submit" form="ficha-cliente-form" disabled={salvar.isPending}
              className="h-11 px-8 text-xs font-bold uppercase tracking-widest">
              Salvar
            </LiquidGlassButton>
          </motion.div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
