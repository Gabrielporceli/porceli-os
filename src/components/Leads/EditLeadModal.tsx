import { lerMoeda } from "@/lib/utils";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { LiquidGlassButton } from "@/components/ui/liquid-glass-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Save, X } from 'lucide-react';
import { ArrowRight, CalendarRemove, ExportSquare, Trash } from 'iconsax-react';
import { Lead } from "@/hooks/useLeads";

import { DatePicker } from "@/components/ui/date-picker";
import { TimePicker } from "@/components/ui/time-picker";
import { parseISO, format } from "date-fns";
import { Switch } from "@/components/ui/switch";
import { QRCode } from "@/components/ui/qr-code";

interface Stage {
  id: string;
  name: string;
  color: string;
}

interface EditLeadModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lead: Lead | null;
  stages: Stage[];
  onUpdateLead: (lead: Lead) => void;
  onDeleteLead?: (lead: Lead) => void;
}

export function EditLeadModal({
  open,
  onOpenChange,
  lead,
  stages,
  onUpdateLead,
  onDeleteLead,
}: EditLeadModalProps) {
  const [formData, setFormData] = useState({
    name: "",
    company: "",
    phone: "",
    email: "",
    stage: "",
    value: "",
    data_fechamento: "",
    notes: "",
    proposta_url: "",
    meeting_date: "",
    meeting_time: "",
    reuniao_realizada: false,
  });

  useEffect(() => {
    if (lead) {
      setFormData({
        name: lead.name || "",
        company: lead.company || "",
        phone: lead.phone || "",
        email: lead.email || "",
        stage: lead.stage || "",
        value: lead.value ? `R$ ${lead.value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : "",
        data_fechamento: lead.data_fechamento || "",
        notes: lead.notes || "",
        proposta_url: lead.proposta_url || "",
        meeting_date: lead.meeting_date ? format(parseISO(lead.meeting_date), "yyyy-MM-dd") : "",
        meeting_time: lead.meeting_date ? format(parseISO(lead.meeting_date), "HH:mm") : "",
        reuniao_realizada: lead.reuniao_realizada || false,
      });
    }
  }, [lead]);

  const handleSave = () => {
    // Validação básica - apenas Nome e Etapa são obrigatórios
    if (!lead || !formData.name.trim() || !formData.stage) {
      console.log('Validation failed:', { lead, name: formData.name, stage: formData.stage });
      return;
    }

    // Converter valor monetário
    const value = lerMoeda(formData.value) || null;

    const updatedLead: Lead = {
      ...lead,
      name: formData.name,
      company: formData.company,
      phone: formData.phone,
      email: formData.email || null,
      stage: formData.stage,
      value: value,
      data_fechamento: formData.data_fechamento || null,
      notes: formData.notes || null,
      proposta_url: normalizarUrl(formData.proposta_url),
      meeting_date: formData.meeting_date && formData.meeting_time 
        ? new Date(`${formData.meeting_date}T${formData.meeting_time}:00`).toISOString()
        : formData.meeting_date || null,
      reuniao_realizada: formData.reuniao_realizada,
      updated_at: new Date().toISOString(),
    };

    onUpdateLead(updatedLead);
    onOpenChange(false);
  };

  // Aceita o link colado sem https:// (ex.: proposta.vercel.app/cliente).
  const normalizarUrl = (url: string) => {
    const limpo = url.trim();
    if (!limpo) return null;
    return /^https?:\/\//i.test(limpo) ? limpo : `https://${limpo}`;
  };

  const handleInputChange = (field: string, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleCancelMeeting = () => {
    setFormData(prev => ({
      ...prev,
      meeting_date: "",
      meeting_time: "",
      reuniao_realizada: false
    }));
  };

  const formatCurrency = (value: string) => {
    const numbers = value.replace(/\D/g, "");
    if (!numbers) return "";
    const amount = parseInt(numbers) / 100;
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(amount);
  };

  const handleValueChange = (value: string) => {
    const formatted = formatCurrency(value);
    handleInputChange("value", formatted);
  };

  const getStageSelected = () => {
    const selected = stages.find(s => s.id === formData.stage);
    if (!selected) return <span className="text-white">Selecione uma etapa</span>;
    return (
      <span className="flex items-center gap-2">
        <span className={`w-3 h-3 rounded-full ${selected.color}`} />
        {selected.name}
      </span>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="text-white w-full max-w-[500px] !overflow-hidden"
        chip={<DialogTitle className="truncate font-semibold tracking-tight">Editar Lead</DialogTitle>}
      >
        {/* QR de acesso rápido à conversa — só desktop, flutuando à direita.
            Tile branco + módulos escuros (estilo QR de pagamento): contraste
            máximo pra câmera e visual limpo. O QR inteiro é um botão que abre
            a mesma conversa do link codificado. */}
        {lead?.id && (() => {
          const conversationUrl = lead.phone
            ? `https://wa.me/${lead.phone.replace(/\D/g, "")}`
            : `https://porceli.com/lead/${lead.id}`;
          return (
            <div className="absolute top-0 -right-[300px] hidden lg:block w-[280px]">
              <div className="liquid-glass rounded-3xl p-6 flex flex-col items-center gap-5">
                <div className="w-full text-center space-y-1">
                  <p className="text-[11px] font-bold text-white/50 uppercase tracking-widest">Conversa</p>
                  <h3 className="text-lg font-semibold tracking-tight text-white line-clamp-1">{lead.name}</h3>
                </div>

                {/* QR direto sobre o vidro, sem tile de fundo — decisão de
                    design, tomada ciente do risco.

                    O padrão seguro é fundo SÓLIDO e uniforme atrás do código,
                    porque o leitor precisa de contraste constante. Aqui o
                    fundo é vidro translúcido sobre o wallpaper, e o wallpaper
                    tem regiões claras: o contraste varia ao longo do código,
                    então a leitura pode falhar em ângulo ruim ou pouca luz.

                    SE PRECISAR REVERTER: basta envolver o QR num tile sólido
                    escuro — `rounded-[26px] bg-[#141419] p-5` neste botão —
                    mantendo os módulos claros. Volta a ter contraste uniforme
                    sem trazer o bloco branco de volta. */}
                <button
                  type="button"
                  onClick={() => window.open(conversationUrl, "_blank", "noopener,noreferrer")}
                  aria-label={`Abrir conversa com ${lead.name}`}
                  className="group relative block rounded-[22px] p-1 text-white cursor-pointer
                    transition-transform duration-300 ease-out
                    active:scale-[0.97]
                    focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:ring-offset-4 focus-visible:ring-offset-transparent"
                >
                  {/* radius 0: módulos retos. Com contraste já no limite, a
                      quina cheia é o que dá mais área de módulo pro leitor. */}
                  <QRCode value={conversationUrl} radius={0} className="w-[180px]" />

                  {/* Camada de ação, revelada no hover.
                      Feita com COR (background-color/color) e não com opacity:
                      animar opacity promove o elemento a camada composta e,
                      dentro de um painel com backdrop-filter, isso acende a
                      "tarja" nos vidros ao redor. Ver src/lib/appBackground.ts. */}
                  <span className="pointer-events-none absolute -inset-2 flex items-center justify-center rounded-[26px] bg-transparent transition-colors duration-300 group-hover:bg-[#0d0b12]/[0.82]">
                    <span className="flex items-center gap-1.5 rounded-full bg-transparent px-3.5 py-2 text-xs font-semibold text-transparent transition-colors duration-300 group-hover:bg-white group-hover:text-[#18181d]">
                      Abrir conversa
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </span>
                </button>

                <p className="text-[11px] text-white/50">Escaneie ou clique para abrir</p>
              </div>
            </div>
          );
        })()}

        <div className="overflow-y-auto p-6" style={{ maxHeight: '60vh' }}>
          <div className="space-y-4">
          <div className="space-y-2">
            <Label className="text-white/70 text-sm font-medium">Nome</Label>
            <Input
              value={formData.name}
              onChange={(e) => handleInputChange("name", e.target.value)}
              placeholder="Nome do lead"
              className="bg-white/[0.03] border-white/[0.06] focus:border-white/40 text-white placeholder:text-white/50 h-11 rounded-xl transition-all"
            />
          </div>

          <div className="space-y-2">
            <Label className="text-white/70 text-sm font-medium">Empresa</Label>
            <Input
              value={formData.company}
              onChange={(e) => handleInputChange("company", e.target.value)}
              placeholder="Nome da empresa"
              className="bg-white/[0.03] border-white/[0.06] focus:border-white/40 text-white placeholder:text-white/50 h-11 rounded-xl transition-all"
            />
          </div>

          <div className="space-y-2">
            <Label className="text-white/70 text-sm font-medium">Telefone</Label>
            <Input
              value={formData.phone}
              onChange={(e) => handleInputChange("phone", e.target.value)}
              placeholder="(11) 99999-9999"
              className="bg-white/[0.03] border-white/[0.06] focus:border-white/40 text-white placeholder:text-white/50 h-11 rounded-xl transition-all"
            />
          </div>

          <div className="space-y-2">
            <Label className="text-white/70 text-sm font-medium">Etapa</Label>
            <Select value={formData.stage} onValueChange={(value) => handleInputChange("stage", value)}>
              <SelectTrigger className="bg-white/[0.03] border-white/[0.06] h-11 rounded-xl text-white/70">
                <SelectValue>{getStageSelected()}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {stages.map((stage) => (
                  <SelectItem key={stage.id} value={stage.id}>
                    <span className="flex items-center gap-3 font-medium">
                      <span className={`w-3 h-3 rounded-full ${stage.color}`} />
                      {stage.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className="text-white/70 text-sm font-medium">Email (Opcional)</Label>
            <Input
              value={formData.email || ""}
              onChange={(e) => handleInputChange("email", e.target.value)}
              placeholder="email@exemplo.com"
              className="bg-white/[0.03] border-white/[0.06] focus:border-white/40 text-white placeholder:text-white/50 h-11 rounded-xl transition-all"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-white/70 text-sm font-medium">Valor (Opcional)</Label>
              <Input
                value={formData.value || ""}
                onChange={(e) => handleValueChange(e.target.value)}
                placeholder="R$ 0,00"
                className="bg-white/[0.03] border-white/[0.06] focus:border-white/40 text-white placeholder:text-white/50 h-11 rounded-xl transition-all"
                inputMode="decimal"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-white/70 text-sm font-medium">Data de Fechamento</Label>
              <DatePicker
                curto
                placeholder="Previsão"
                date={formData.data_fechamento ? parseISO(formData.data_fechamento) : undefined}
                setDate={(d) => handleInputChange("data_fechamento", d ? format(d, "yyyy-MM-dd") : "")}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-white/70 text-sm font-medium">Link da Proposta (Opcional)</Label>
            <div className="flex items-center gap-2">
              <Input
                value={formData.proposta_url}
                onChange={(e) => handleInputChange("proposta_url", e.target.value)}
                placeholder="https://..."
                inputMode="url"
                className="bg-white/[0.03] border-white/[0.06] focus:border-white/40 text-white placeholder:text-white/50 h-11 rounded-xl transition-all"
              />
              {formData.proposta_url.trim() && (
                <button
                  type="button"
                  onClick={() => window.open(normalizarUrl(formData.proposta_url) ?? "", "_blank", "noopener,noreferrer")}
                  title="Abrir proposta"
                  aria-label="Abrir proposta"
                  className="h-11 w-11 shrink-0 flex items-center justify-center rounded-xl bg-white/[0.03] border border-white/[0.06] text-white/70 hover:text-white hover:bg-white/[0.06] transition-colors"
                >
                  <ExportSquare className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-white/70 text-sm font-medium">Observações (Opcional)</Label>
            <Input
              value={formData.notes || ""}
              onChange={(e) => handleInputChange("notes", e.target.value)}
              placeholder="Observações sobre o lead"
              className="bg-white/[0.03] border-white/[0.06] focus:border-white/40 text-white placeholder:text-white/50 h-11 rounded-xl transition-all"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-white/70 text-sm font-medium">Data da Reunião</Label>
              <DatePicker
                date={formData.meeting_date ? parseISO(formData.meeting_date) : undefined}
                setDate={(newDate) => {
                  handleInputChange("meeting_date", newDate ? format(newDate, "yyyy-MM-dd") : "");
                }}
              />
            </div>

            <div className="space-y-2">
              <Label className="text-white/70 text-sm font-medium">Hora da Reunião</Label>
              <TimePicker className="h-11"
                value={formData.meeting_time}
                onChange={(time) => handleInputChange("meeting_time", time)}
              />
            </div>
          </div>

          <div className="flex items-center justify-between p-4 bg-white/[0.03] border border-white/[0.06] rounded-xl">
            <div className="space-y-0.5">
              <Label className="text-white font-medium">Reunião Realizada?</Label>
              <p className="text-white/50 text-xs text-balance">
                Marque se a reunião com este lead já aconteceu.
              </p>
            </div>
            <Switch
              checked={formData.reuniao_realizada}
              onCheckedChange={(checked) => handleInputChange("reuniao_realizada", checked)}
            />
          </div>

          <div className="flex items-center justify-between p-4 bg-red-500/5 border border-red-500/10 rounded-xl">
            <div className="space-y-0.5">
              <Label className="text-red-400 font-medium">Reunião Cancelada?</Label>
              <p className="text-red-400/40 text-xs text-balance">
                Clique para limpar os dados de agendamento.
              </p>
            </div>
            <Button 
              type="button" 
              variant="outline" 
              size="sm"
              onClick={handleCancelMeeting}
              className="border-red-500/30 text-red-500 hover:bg-red-500/20 hover:text-red-400 transition-all rounded-lg gap-2"
            >
              <CalendarRemove className="w-3.5 h-3.5" />
              Limpar
            </Button>
          </div>

          </div>
        </div>

        <div className="flex items-center justify-end gap-6 p-6 border-t border-white/[0.06] shrink-0">
          <motion.div
          >
            <button type="button" onClick={() => onOpenChange(false)} className="acao-texto">Cancelar</button>
          </motion.div>
          <motion.div
            className="flex-[2]"
          >
            <LiquidGlassButton tint="primary" onClick={handleSave} className="h-11 px-8 text-xs font-bold uppercase tracking-widest">
              <Save className="w-4 h-4 mr-2" />
              Salvar
            </LiquidGlassButton>
          </motion.div>
          {onDeleteLead && (
            <motion.div
            >
              <LiquidGlassButton
                tint="danger"
                type="button"
                onClick={() => {
                  if (lead) {
                    onDeleteLead(lead);
                  }
                }}
                className="h-12 w-12"
                title="Excluir Lead"
              >
                <Trash className="w-5 h-5" />
              </LiquidGlassButton>
            </motion.div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
