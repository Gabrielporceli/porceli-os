import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';
import { X } from 'lucide-react';
import { Chart, DollarCircle, Gps, PercentageSquare, Profile2User, TrendUp, UserTick, Wallet } from 'iconsax-react';
import type { ForecastSummary } from '../../../lib/funnelMath';
import { formatCurrency, formatNumber } from '../../../lib/format';
import { useFunnelActions } from '../funnelContext';
import { SCENARIOS, type Scenario } from '../../../lib/scenarios';

type ForecastNodeProps = NodeProps & {
  data: { computed?: ForecastSummary; scenario?: Scenario; scenarios?: Record<Scenario, ForecastSummary> };
};

function ForecastNodeImpl({ id, data }: ForecastNodeProps) {
  const { deleteNode } = useFunnelActions();
  const s = data.computed ?? { people: 0, leads: 0, revenue: 0, expenses: 0, profit: 0, cpl: null, roi: null };

  return (
    <div className="group w-[26rem] cursor-grab select-none overflow-hidden rounded-2xl bg-[#6829C0] shadow-lg shadow-black/40">
      <div className="flex items-center gap-1.5 px-4 pb-1 pt-3">
        <Chart size={14} className="text-white/70" />
        <span className="flex-1 text-[10px] font-black uppercase tracking-widest text-white/70">Projeção</span>
        <button
          type="button"
          onClick={() => deleteNode(id)}
          className="nodrag nopan text-white/50 opacity-0 transition-opacity hover:text-white group-hover:opacity-100"
          title="Remover"
        >
          <X size={13} />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 p-2">
        <Stat icon={Profile2User} label="Pessoas" value={formatNumber(s.people)} />
        <Stat icon={UserTick} label="Leads / Conversões" value={formatNumber(s.leads)} />
        <Stat icon={DollarCircle} label="Receita" value={formatCurrency(s.revenue)} />
        <Stat icon={Wallet} label="Investimento" value={formatCurrency(s.expenses)} />
        <Stat icon={Gps} label="Custo / lead" value={s.cpl === null ? '—' : formatCurrency(s.cpl)} />
        <Stat icon={TrendUp} label="Lucro" value={formatCurrency(s.profit)} />
      </div>
      <div className="flex items-center justify-between px-4 py-2.5">
        <span className="flex items-center gap-1.5 text-[11px] text-white/70">
          <PercentageSquare size={12} /> Retorno sobre investimento
        </span>
        <span className="text-sm font-black tabular-nums text-white">{s.roi === null ? '—' : `${s.roi.toFixed(2)}x`}</span>
      </div>
      {data.scenarios && (
        <div className="border-t border-white/10 px-4 py-2.5">
          <div className="grid grid-cols-[0.9fr_repeat(4,minmax(0,1fr))] gap-x-2 gap-y-1 text-[10px]">
            <span />
            {SCENARIOS.map((sc) => (
              <span
                key={sc.id}
                className={`text-right font-semibold ${data.scenario === sc.id ? 'text-white' : 'text-white/50'}`}
              >
                {sc.label}
              </span>
            ))}
            <Row label="Leads" values={SCENARIOS.map((sc) => formatNumber(data.scenarios![sc.id].leads))} />
            <Row label="Receita" values={SCENARIOS.map((sc) => formatCurrency(data.scenarios![sc.id].revenue))} />
            <Row label="Lucro" values={SCENARIOS.map((sc) => formatCurrency(data.scenarios![sc.id].profit))} />
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ label, values }: { label: string; values: string[] }) {
  return (
    <>
      <span className="text-white/50">{label}</span>
      {values.map((v, i) => (
        <span key={i} className="truncate text-right font-bold tabular-nums text-white">
          {v}
        </span>
      ))}
    </>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Profile2User;
  label: string;
  value: string;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-lg bg-white/10 p-3">
      <span className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-white/70">
        <Icon size={12} /> {label}
      </span>
      <span className="text-lg font-black tabular-nums tracking-tight text-white">{value}</span>
    </div>
  );
}

export const ForecastNode = memo(ForecastNodeImpl);
