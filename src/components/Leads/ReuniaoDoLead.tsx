import { LiquidGlassButton } from "@/components/ui/liquid-glass-button";
import { Switch } from "@/components/ui/switch";
import { Recolhe } from "@/components/ui/troca-suave";

interface Props {
  realizada: boolean;
  onRealizada: (valor: boolean) => void;
  /** Há data ou hora marcada: só aí faz sentido falar em cancelar. */
  marcada: boolean;
  onLimpar: () => void;
}

/** Situação da reunião do lead, igual nas janelas de novo lead e de editar. */
export function ReuniaoDoLead({ realizada, onRealizada, marcada, onLimpar }: Props) {
  return (
    <div className="rounded-xl bg-white/[0.06] px-4">
      <label className="flex cursor-pointer items-center justify-between gap-4 py-3.5">
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-white">Reunião realizada</span>
          <span className="block text-xs text-white/50">Marque se a conversa já aconteceu</span>
        </span>
        <Switch checked={realizada} onCheckedChange={onRealizada} />
      </label>
      <Recolhe aberto={marcada} margem={[0, 0]}>
        <div className="flex items-center justify-between gap-4 border-t border-white/10 py-3.5">
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-white">Reunião cancelada</span>
            <span className="block text-xs text-white/50">Apaga a data e a hora marcadas</span>
          </span>
          <LiquidGlassButton type="button" onClick={onLimpar} className="h-9 shrink-0 px-4 text-xs font-bold uppercase tracking-widest">
            Limpar
          </LiquidGlassButton>
        </div>
      </Recolhe>
    </div>
  );
}
