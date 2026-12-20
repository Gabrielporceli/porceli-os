import { Filter, SearchNormal1 } from "iconsax-react";
import { Input } from "@/components/ui/input";
import { FiltroMultiplo, PILULA_FILTRO } from "@/components/ui/filtro-multiplo";
import { LiquidGlassButton } from "@/components/ui/liquid-glass-button";
import { usePlansContext } from "@/contexts/PlansContext";
import { cn } from "@/lib/utils";

interface ClientsSearchProps {
  searchTerm: string;
  onSearchChange: (value: string) => void;
  status: string[];
  onStatusChange: (value: string[]) => void;
  plan: string[];
  onPlanChange: (value: string[]) => void;
  onFiltersOpen: () => void;
  onNewClient: () => void;
}

const STATUS = ["Ativo", "A vencer", "Vencido"];

/**
 * Barra única de busca e filtros, igual à do Tracking.
 * Raio concêntrico: pílula de 44px (22) + 12px de respiro = 34px.
 */
export function ClientsSearch({
  searchTerm, onSearchChange, status, onStatusChange, plan, onPlanChange, onFiltersOpen, onNewClient,
}: ClientsSearchProps) {
  const { getPlanNames } = usePlansContext();
  const botao = "h-11 flex-1 px-5 text-xs font-bold uppercase tracking-widest lg:flex-none";
  return (
    <div className="surface-flat flex flex-col gap-3 !rounded-[34px] p-3 lg:flex-row lg:items-center">
      <div className="grid flex-1 grid-cols-2 gap-3 lg:grid-cols-[2fr_1fr_1fr]">
        <div className="relative col-span-2 lg:col-span-1">
          <SearchNormal1 className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/50" />
          <Input
            placeholder="Buscar clientes..."
            className={cn(PILULA_FILTRO, "pl-11 text-white placeholder:text-white/50")}
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
        <FiltroMultiplo rotuloTodos="Todos os status" rotuloPlural="status" selecionados={status} onChange={onStatusChange} opcoes={STATUS} />
        <FiltroMultiplo rotuloTodos="Todos os planos" rotuloPlural="planos" selecionados={plan} onChange={onPlanChange} opcoes={getPlanNames()} />
      </div>
      <div className="flex shrink-0 gap-3">
        <LiquidGlassButton onClick={onFiltersOpen} className={botao}>
          <Filter className="h-4 w-4" />
          Filtros
        </LiquidGlassButton>
        <LiquidGlassButton tint="primary" onClick={onNewClient} className={cn(botao, "whitespace-nowrap")}>
          Novo Cliente
        </LiquidGlassButton>
      </div>
    </div>
  );
}
