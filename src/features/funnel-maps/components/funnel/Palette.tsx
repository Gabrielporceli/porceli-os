import { useMemo, useState, type DragEvent } from 'react';
import { Add, Chart, Filter, Image as ImageIcon, SearchNormal1, SidebarLeft, SidebarRight, Stickynote } from 'iconsax-react';
import { ElementIcon } from './ElementIcon';
import { PillTabs } from '@/components/ui/pill-tabs';
import {
  ELEMENT_LIBRARY,
  TRAFFIC_GROUPS,
  TRAFFIC_GROUP_ORDER,
  type ElementVariant,
  type FunnelNodeCategory,
} from '../../types/funnel';

export type DragPayload =
  | { type: 'funnelNode' | 'pageNode'; category: FunnelNodeCategory; variantId: string }
  | { type: 'noteNode' }
  | { type: 'imageNode' }
  | { type: 'forecastNode' }
  | { type: 'funnelChartNode' };

const TABS: { id: FunnelNodeCategory; label: string }[] = [
  { id: 'traffic', label: 'Fontes' },
  { id: 'page', label: 'Páginas' },
  { id: 'action', label: 'Ações' },
  { id: 'offline', label: 'Offline' },
];

function payloadFor(category: FunnelNodeCategory, variantId: string): DragPayload {
  return { type: category === 'page' ? 'pageNode' : 'funnelNode', category, variantId };
}

interface PaletteProps {
  onDragStart: (event: DragEvent, payload: DragPayload) => void;
}

/** Collapsible element panel dressed in the same liquid-glass material as
 *  the rest of the CRM: search, a pill-segmented tab row and a sectioned
 *  icon grid, with a dashed "Personalizado" tile on every tab that drops a
 *  fully editable card (all metrics available) onto the canvas. */
export function Palette({ onDragStart }: PaletteProps) {
  // Em telas estreitas a coluna já abre recolhida, pra o mapa ter espaço.
  const [collapsed, setCollapsed] = useState(() => typeof window !== 'undefined' && window.innerWidth < 1100);
  const [tab, setTab] = useState<FunnelNodeCategory>('traffic');
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();

  const filtered = useMemo(
    () => ELEMENT_LIBRARY[tab].filter((v) => v.id !== 'custom' && v.label.toLowerCase().includes(q)),
    [tab, q],
  );

  const trafficGroups = useMemo(() => {
    if (tab !== 'traffic') return null;
    return TRAFFIC_GROUP_ORDER.map((group) => ({
      group,
      items: TRAFFIC_GROUPS[group]
        .filter((id) => id !== 'custom')
        .map((id) => ELEMENT_LIBRARY.traffic.find((v) => v.id === id))
        .filter((v): v is ElementVariant => !!v && v.label.toLowerCase().includes(q)),
    })).filter((g) => g.items.length > 0);
  }, [tab, q]);

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        title="Mostrar elementos"
        className="surface-flat no-elevation flex w-10 shrink-0 flex-col items-center rounded-3xl pt-4 text-white/50 hover:text-white"
      >
        <SidebarRight size={16} />
      </button>
    );
  }

  return (
    <aside className="surface-flat no-elevation flex w-60 shrink-0 flex-col overflow-hidden rounded-3xl text-white xl:w-72">
      {/* SearchNormal1 + collapse */}
      <div className="flex items-center gap-2 border-b border-white/[0.06] px-4 py-3">
        <div className="flex flex-1 items-center gap-2 rounded-full bg-white/[0.06] px-3 py-1.5">
          <SearchNormal1 size={13} className="shrink-0 text-white/50" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar…"
            className="w-full bg-transparent text-sm text-white outline-none placeholder:text-white/50"
          />
        </div>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          title="Recolher painel"
          className="shrink-0 text-white/50 hover:text-white"
        >
          <SidebarLeft size={15} />
        </button>
      </div>

      {/* Pill-segmented tabs */}
      <div className="border-b border-white/[0.06] p-2">
        <PillTabs
          fill
          items={TABS.map((x) => ({ value: x.id, label: x.label }))}
          value={tab}
          onChange={(v) => setTab(v as FunnelNodeCategory)}
          className="[&>button]:!px-1 [&>button]:!text-[11px]"
        />
      </div>

      {/* Grid — the scroll area itself is capped short of the panel's full
          height (pb-3 on this non-scrolling wrapper), so there's always a
          small visible gap below it, not just after scrolling all the way
          down. */}
      <div className="flex min-h-0 flex-1 flex-col pb-3">
        <div className="scrollbar-hide min-h-0 flex-1 overflow-y-auto px-3 pt-3">
          {trafficGroups ? (
            trafficGroups.map(({ group, items }) => (
              <Section key={group} title={group}>
                <Grid category={tab} items={items} onDragStart={onDragStart} />
              </Section>
            ))
          ) : (
            <Grid category={tab} items={filtered} onDragStart={onDragStart} />
          )}

          {/* Custom card */}
          <Section title="Personalizado">
            <div
              draggable
              onDragStart={(e) => onDragStart(e, payloadFor(tab, 'custom'))}
              title="Card personalizado com todas as métricas"
              className="flex w-16 cursor-grab flex-col items-center gap-1 rounded-lg p-1 hover:bg-white/[0.06] active:cursor-grabbing"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white/70">
                <Add size={18} />
              </span>
              <span className="w-full truncate text-center text-[11px] leading-tight text-white/50">Criar</span>
            </div>
          </Section>

          {/* Tools */}
          <Section title="Ferramentas">
            <div className="flex flex-wrap gap-1.5">
              <ToolChip icon={Stickynote} label="Nota" className="bg-white/[0.06] text-white/70 hover:bg-white/10" onDragStart={(e) => onDragStart(e, { type: 'noteNode' })} />
              <ToolChip icon={ImageIcon} label="Imagem" className="bg-white/[0.06] text-white/70 hover:bg-white/10" onDragStart={(e) => onDragStart(e, { type: 'imageNode' })} />
              <ToolChip icon={Chart} label="Projeção" className="bg-white/[0.06] text-white/70 hover:bg-white/10" onDragStart={(e) => onDragStart(e, { type: 'forecastNode' })} />
              <ToolChip icon={Filter} label="Funil" className="bg-white/[0.06] text-white/70 hover:bg-white/10" onDragStart={(e) => onDragStart(e, { type: 'funnelChartNode' })} />
            </div>
          </Section>
        </div>
      </div>
    </aside>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-4">
      <p className="mb-2 text-[11px] font-semibold text-white/50">{title}</p>
      {children}
    </div>
  );
}

function Grid({
  category,
  items,
  onDragStart,
}: {
  category: FunnelNodeCategory;
  items: ElementVariant[];
  onDragStart: (event: DragEvent, payload: DragPayload) => void;
}) {
  return (
    <div className="flex flex-wrap gap-x-1 gap-y-2">
      {items.map((variant) => (
        <div
          key={variant.id}
          draggable
          onDragStart={(e) => onDragStart(e, payloadFor(category, variant.id))}
          title={variant.label}
          className="flex w-16 cursor-grab flex-col items-center gap-1 rounded-lg p-1 hover:bg-white/[0.06] active:cursor-grabbing"
        >
          <ElementIcon category={category} variant={variant} size={44} />
          <span className="w-full line-clamp-2 break-words text-center text-[11px] leading-tight text-white/50">{variant.label}</span>
        </div>
      ))}
    </div>
  );
}

function ToolChip({
  icon: Icon,
  label,
  className,
  onDragStart,
}: {
  icon: typeof Stickynote;
  label: string;
  className: string;
  onDragStart: (event: DragEvent) => void;
}) {
  return (
    <div
      draggable
      onDragStart={onDragStart}
      className={`flex cursor-grab items-center gap-1.5 rounded-full px-3 py-1.5 transition-[background-color,transform] duration-150 active:scale-[.97] active:cursor-grabbing ${className}`}
    >
      <Icon size={13} /> <span className="text-[11px] font-medium">{label}</span>
    </div>
  );
}
