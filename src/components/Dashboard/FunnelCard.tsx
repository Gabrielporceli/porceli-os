/**
 * Etapas do funil: o valor em aberto no topo, uma barra dividida pelo valor de
 * cada etapa e a lista na ordem do Kanban (cor, nome, leads e valor).
 *
 * A cor é a mesma da coluna no Kanban, em tom mais claro para o card escuro.
 * Etapa sem lead continua na lista: zerada também é informação.
 */
import { Card } from "@/components/ui/card";
import { AnimatedValue } from "@/components/ui/AnimatedValue";
import { cn } from "@/lib/utils";

interface Etapa {
  name: string;
  count: number;
  value: number;
  color: string;
}

interface Props {
  etapas: Etapa[];
  className?: string;
}

/** Cor da coluna do Kanban ("bg-green-500") → tom usado aqui. */
const TONS: Record<string, string> = {
  gray: "#b9b6b8", slate: "#b9b6b8", zinc: "#b9b6b8",
  green: "#6fd39a", emerald: "#6fd39a", teal: "#5fd0c5", cyan: "#6fd0ea",
  blue: "#8cc4ff", indigo: "#9aa5ff", purple: "#b48cf5", violet: "#b48cf5",
  pink: "#f59ac8", red: "#ff9a7c", rose: "#ff9a7c", orange: "#ffb070",
  yellow: "#f4d774", amber: "#f4d774", lime: "#cdf06a",
};
const tomDe = (cor: string) => TONS[cor.match(/bg-([a-z]+)/)?.[1] ?? ""] ?? TONS.gray;
const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function FunnelCard({ etapas, className }: Props) {
  const leads = etapas.reduce((s, e) => s + e.count, 0);
  const total = etapas.reduce((s, e) => s + e.value, 0);
  const comValor = etapas.filter((e) => e.value > 0);

  return (
    <Card className={cn("surface-flat flex flex-col p-5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[10px] font-black uppercase tracking-widest text-white/50">Etapas do funil</h3>
        <span className="shrink-0 text-xs text-white/50">{leads} lead{leads === 1 ? "" : "s"}</span>
      </div>

      {etapas.length === 0 ? (
        <p className="m-auto text-sm text-white/40">Nenhuma etapa no funil</p>
      ) : (
        <>
          <p className="mt-3 text-3xl font-semibold tracking-tighter tabular-nums text-white">
            <AnimatedValue value={reais(total)} />
          </p>

          <div className="my-4 flex h-9 gap-1" aria-hidden>
            {comValor.length === 0 && <span className="flex-1 rounded-lg bg-white/[0.08]" />}
            {comValor.map((e) => (
              <span
                key={e.name}
                title={`${e.name}: ${reais(e.value)}`}
                className="min-w-2 rounded-lg transition-[flex-grow] duration-500 ease-out"
                style={{ background: tomDe(e.color), flexGrow: e.value, flexBasis: 0 }}
              />
            ))}
          </div>

          <ul className="flex flex-1 flex-col">
            {etapas.map((e) => (
              <li key={e.name} className="flex min-h-11 flex-1 items-center gap-3 border-t border-white/10 py-2 text-sm">
                <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: tomDe(e.color) }} />
                <span className="min-w-0 flex-1 truncate text-white/85">
                  {e.name} <span className="ml-1 tabular-nums text-white/50">{e.count}</span>
                </span>
                <span className={cn("shrink-0 tabular-nums", e.value > 0 ? "font-semibold text-white" : "text-white/40")}>
                  {e.value > 0 ? reais(e.value) : "Sem valor"}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
