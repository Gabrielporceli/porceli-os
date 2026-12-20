import { Calendar, Cup, WalletMoney } from "iconsax-react";
import { format } from "date-fns";
import { AnimatedValue } from "@/components/ui/AnimatedValue";
import type { Lead } from "@/hooks/useLeads";
import type { Stage } from "@/hooks/useStages";

const normalizar = (nome: string) => nome.trim().toLowerCase();
/** Etapas que não contam como negócio em aberto (as mesmas que o Dashboard tira do funil). */
const FORA_DO_FUNIL = new Set(["mentorado", "cliente", "geladeira", "equipe", "ignorar", "lead casa"]);

const resumir = (leads: Lead[]) => ({
  quantos: leads.length,
  valor: leads.reduce((s, l) => s + (l.value ?? 0), 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }),
});

/** Três números no topo do Funil. "Este mês" usa a data de fechamento do lead. */
export function ResumoFunil({ leads, stages }: { leads: Lead[]; stages: Stage[] }) {
  const etapa = new Map(stages.map((s) => [s.id, normalizar(s.name)]));
  const mes = format(new Date(), "yyyy-MM");
  const nomeDe = (l: Lead) => etapa.get(l.stage ?? "");
  const noMes = (l: Lead) => !!l.data_fechamento?.startsWith(mes);

  const abertosLista = leads.filter((l) => nomeDe(l) && !FORA_DO_FUNIL.has(nomeDe(l)!));
  const abertos = resumir(abertosLista);
  const fecham = resumir(abertosLista.filter(noMes));
  const ganhos = resumir(leads.filter((l) => nomeDe(l) === "cliente" && noMes(l)));

  const itens = [
    { icone: WalletMoney, valor: abertos.valor, texto: `Em aberto · ${abertos.quantos} ${abertos.quantos === 1 ? "lead" : "leads"}` },
    { icone: Calendar, valor: fecham.valor, texto: `Fecha este mês · ${fecham.quantos} ${fecham.quantos === 1 ? "lead" : "leads"}` },
    { icone: Cup, valor: ganhos.valor, texto: `Ganho no mês · ${ganhos.quantos}` },
  ];

  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
      {itens.map(({ icone: Icone, valor, texto }) => (
        <div key={texto.split(" ·")[0]} className="flex items-center gap-3">
          <span className="liquid-glass flex h-11 w-11 shrink-0 items-center justify-center !rounded-full">
            <Icone size={18} className="text-white" />
          </span>
          <div>
            <p className="whitespace-nowrap text-lg font-semibold leading-tight tabular-nums tracking-tighter text-white">
              <AnimatedValue value={valor} />
            </p>
            <p className="whitespace-nowrap text-xs font-medium text-white/50">{texto}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
