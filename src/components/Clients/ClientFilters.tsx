import { useEffect, useState } from "react";
import { format, parseISO } from "date-fns";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { FiltroMultiplo } from "@/components/ui/filtro-multiplo";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LiquidGlassButton } from "@/components/ui/liquid-glass-button";
import { usePlansContext } from "@/contexts/PlansContext";

interface FilterState {
  status: string[];
  plan: string[];
  contractPeriod: { start: string; end: string };
  location: string;
}

interface ClientFiltersProps {
  isOpen: boolean;
  onClose: () => void;
  filters: FilterState;
  onFiltersChange: (filters: FilterState) => void;
}

const STATUS = ["Ativo", "A vencer", "Vencido"];
const VAZIO: FilterState = { status: [], plan: [], contractPeriod: { start: "", end: "" }, location: "" };

export function ClientFilters({ isOpen, onClose, filters, onFiltersChange }: ClientFiltersProps) {
  const [rascunho, setRascunho] = useState<FilterState>(filters);
  const { getPlanNames } = usePlansContext();

  // Reabrir começa do que está valendo: fechar sem filtrar descarta a mudança.
  useEffect(() => {
    if (isOpen) setRascunho(filters);
  }, [isOpen, filters]);

  const mudar = (parte: Partial<FilterState>) => setRascunho((r) => ({ ...r, ...parte }));
  const aplicar = (valor: FilterState) => {
    onFiltersChange(valor);
    onClose();
  };
  const data = (campo: "start" | "end") => (
    <DatePicker
      curto
      date={rascunho.contractPeriod[campo] ? parseISO(rascunho.contractPeriod[campo]) : undefined}
      setDate={(d) => mudar({ contractPeriod: { ...rascunho.contractPeriod, [campo]: d ? format(d, "yyyy-MM-dd") : "" } })}
      placeholder="Escolher data"
    />
  );

  return (
    <Dialog open={isOpen} onOpenChange={(aberto) => !aberto && onClose()}>
      <DialogContent
        className="max-w-md text-white"
        aria-describedby={undefined}
        chip={<DialogTitle className="truncate font-semibold tracking-tight">Filtros</DialogTitle>}
      >
        <form
          className="space-y-5 p-6"
          onSubmit={(e) => {
            e.preventDefault();
            aplicar(rascunho);
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0 space-y-2">
              <Label>Status</Label>
              <FiltroMultiplo className="rounded-xl" rotuloTodos="Todos" rotuloPlural="status" selecionados={rascunho.status} onChange={(status) => mudar({ status })} opcoes={STATUS} />
            </div>
            <div className="min-w-0 space-y-2">
              <Label>Plano</Label>
              <FiltroMultiplo className="rounded-xl" rotuloTodos="Todos" rotuloPlural="planos" selecionados={rascunho.plan} onChange={(plan) => mudar({ plan })} opcoes={getPlanNames()} />
            </div>
            <div className="min-w-0 space-y-2">
              <Label>Contrato vence de</Label>
              {data("start")}
            </div>
            <div className="min-w-0 space-y-2">
              <Label>Até</Label>
              {data("end")}
            </div>
          </div>

          <div className="space-y-2">
            {/* Este campo sempre procurou no endereço; a empresa é na busca da página. */}
            <Label htmlFor="filtro-endereco">Cidade ou endereço</Label>
            <Input
              id="filtro-endereco"
              placeholder="Ex: Cuiabá"
              value={rascunho.location}
              onChange={(e) => mudar({ location: e.target.value })}
              className="h-11 rounded-xl border-white/[0.06] bg-white/[0.06] text-white placeholder:text-white/50"
            />
          </div>

          <div className="flex items-center gap-3 pt-1">
            <div className="flex-1">
              <button type="button" onClick={() => aplicar(VAZIO)} className="acao-texto">Limpar</button>
            </div>
            <div className="flex-1">
              <LiquidGlassButton tint="primary" type="submit" className="h-11 w-full text-xs font-bold uppercase tracking-widest">
                Filtrar
              </LiquidGlassButton>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
