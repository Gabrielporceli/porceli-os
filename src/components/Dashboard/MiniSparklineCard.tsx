'use client';

import { useId } from 'react';
import { Card } from '@/components/ui/card';
import { Area, AreaChart, ReferenceLine, ResponsiveContainer, Tooltip, YAxis } from 'recharts';
import { cn } from '@/lib/utils';
import { AnimatedValue } from '@/components/ui/AnimatedValue';

type Ponto = { value: number; label?: string };

type MiniSparklineCardProps = {
  title: string;
  value: string;
  /** Linha de apoio sob o número: o que a curva mostra e o período. */
  description?: string;
  change?: number;
  data: Ponto[];
  trend?: 'up' | 'down';
  color?: string;
  className?: string;
  /** Superfície chapada em vez de vidro — pra variar a página. */
  flat?: boolean;
  /** Série que cruza o zero (variação): traceja o zero e não pinta área. */
  linhaZero?: boolean;
  /** Formata o valor no tooltip. */
  formatar?: (v: number) => string;
};

/** Tooltip compacto: mês e valor, no cinza dos menus. */
function Dica({ active, payload, formatar }: any) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload as Ponto;
  return (
    <div className="whitespace-nowrap rounded-xl border border-white/10 bg-[#2F2D2E] shadow-xl px-2.5 py-1.5 text-xs">
      {p.label && <span className="text-white/50">{p.label} · </span>}
      <span className="font-semibold text-white">{formatar ? formatar(p.value) : p.value.toFixed(1)}</span>
    </div>
  );
}

/** Ponto final da curva: onde o número do card está hoje. Anel na cor do fundo. */
function PontoFinal({ cx, cy, index, total, cor }: any) {
  if (index !== total - 1 || cx == null || cy == null) return null;
  return <circle cx={cx} cy={cy} r={3.5} fill={cor} stroke="#2F2D2E" strokeWidth={2} />;
}

export function MiniSparklineCard({
  title,
  value,
  description,
  data,
  trend = 'up',
  color,
  className,
  flat,
  linhaZero,
  formatar,
}: MiniSparklineCardProps) {
  const cor = color || (trend === 'up' ? '#22c55e' : '#ef4444');
  const gradientId = `spark-${useId().replace(/:/g, '')}`;

  // Folga em cima e embaixo para a curva não encostar na borda; com linha do
  // zero, o zero sempre entra na escala.
  const valores = data.map((d) => d.value);
  let min = Math.min(...valores, ...(linhaZero ? [0] : []));
  let max = Math.max(...valores, ...(linhaZero ? [0] : []));
  if (min === max) { min -= 1; max += 1; }
  const folga = (max - min) * 0.18;
  const dominio: [number, number] = [min - folga, max + folga];

  return (
    <Card className={cn(flat ? "surface-flat" : "liquid-glass border-white/[0.06]", "overflow-hidden flex flex-col p-0", className)}>
      <div className="p-5 pb-1">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-widest text-white/50">{title}</p>
        <p className="text-xl font-semibold text-white tracking-tight leading-none 2xl:text-2xl">
          <AnimatedValue value={value} />
        </p>
        {description && <p className="mt-1.5 text-xs text-white/50">{description}</p>}
      </div>

      <div className="mt-auto h-16 w-full min-h-[3.5rem] flex-1 max-h-24">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 20, left: 20, bottom: 12 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={cor} stopOpacity={0.22} />
                <stop offset="100%" stopColor={cor} stopOpacity={0} />
              </linearGradient>
            </defs>
            <YAxis hide domain={dominio} />
            {linhaZero && (
              <ReferenceLine y={0} stroke="rgba(255,255,255,0.15)" strokeDasharray="3 4" />
            )}
            <Tooltip
              content={<Dica formatar={formatar} />}
              cursor={{ stroke: 'rgba(255,255,255,0.15)', strokeWidth: 1 }}
              // Fica DENTRO da área do gráfico (o card corta o que passa da borda):
              // presa no topo da curva e sem sair pelos lados.
              wrapperStyle={{ outline: 'none', zIndex: 20 }}
              position={{ y: 0 }}
              allowEscapeViewBox={{ x: false, y: false }}
              offset={12}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke={cor}
              strokeWidth={2}
              strokeLinecap="round"
              fill={linhaZero ? 'transparent' : `url(#${gradientId})`}
              baseValue={dominio[0]}
              dot={(p: any) => <PontoFinal key={p.index} {...p} total={data.length} cor={cor} />}
              activeDot={{ r: 4, fill: cor, stroke: '#2F2D2E', strokeWidth: 2 }}
              isAnimationActive
              animationBegin={0}
              animationDuration={1400}
              animationEasing="ease-in-out"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
