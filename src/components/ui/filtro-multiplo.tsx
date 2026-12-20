import { Check, ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** Pílula dos campos dentro de uma barra de filtros (44px, sem borda). */
export const PILULA_FILTRO = "h-11 rounded-full border-transparent bg-white/[0.06] transition-colors";

interface Props {
  /** Texto quando nada está marcado, ex.: "Todos os status". */
  rotuloTodos: string;
  /** Usado a partir de dois marcados: "2 planos". */
  rotuloPlural: string;
  selecionados: string[];
  onChange: (valores: string[]) => void;
  opcoes: string[];
  className?: string;
}

/**
 * Filtro com a cara do Select que aceita várias opções (o mesmo do Tracking).
 * Nada marcado = todas. O menu fica aberto entre os cliques.
 */
export function FiltroMultiplo({ rotuloTodos, rotuloPlural, selecionados, onChange, opcoes, className }: Props) {
  const texto =
    selecionados.length === 0 ? rotuloTodos : selecionados.length === 1 ? selecionados[0] : `${selecionados.length} ${rotuloPlural}`;
  const alternar = (v: string) =>
    onChange(selecionados.includes(v) ? selecionados.filter((s) => s !== v) : [...selecionados, v]);

  const linha = (rotulo: string, ativo: boolean, aoClicar: () => void) => (
    <button
      key={rotulo}
      type="button"
      aria-pressed={ativo}
      onClick={aoClicar}
      className={cn(
        "relative flex w-full items-center rounded-xl py-2.5 pl-3.5 pr-9 text-left text-sm font-medium text-white/70 outline-none transition-colors hover:bg-white/[0.06] focus-visible:bg-white/[0.06]",
        ativo && "bg-white/10 text-white",
      )}
    >
      <span className="truncate">{rotulo}</span>
      {ativo && <Check className="absolute right-3 h-4 w-4 text-white/70" />}
    </button>
  );

  return (
    <Popover>
      <PopoverTrigger
        className={cn(
          PILULA_FILTRO,
          "flex w-full items-center justify-between gap-2 px-4 text-sm outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white/40",
          selecionados.length > 0 ? "text-white" : "text-white/70",
          className,
        )}
      >
        <span className="truncate">{texto}</span>
        <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="surface-menu scrollbar-hide max-h-80 w-[var(--radix-popover-trigger-width)] min-w-[12rem] overflow-y-auto p-1 text-white"
      >
        {linha(rotuloTodos, selecionados.length === 0, () => onChange([]))}
        {opcoes.map((o) => linha(o, selecionados.includes(o), () => alternar(o)))}
      </PopoverContent>
    </Popover>
  );
}
