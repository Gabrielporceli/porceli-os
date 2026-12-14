import { useRef, useState } from "react";
import { Add, CloseCircle } from "iconsax-react";

/**
 * Checklist da atividade nova, item a item: escreve no campo "Adicionar item" e
 * Enter (ou o +) põe na lista; cada item pode ser corrigido ou removido. Vira
 * "to-do" dentro da tarefa do Notion.
 */
export function EditorChecklist({
  itens, onChange,
}: { itens: string[]; onChange: (itens: string[]) => void; compacto?: boolean }) {
  const [novo, setNovo] = useState("");
  const campoNovo = useRef<HTMLInputElement>(null);

  const adicionar = () => {
    const t = novo.trim();
    if (!t) return;
    onChange([...itens, t]);
    setNovo("");
    campoNovo.current?.focus();
  };

  return (
    <div className="space-y-1.5">
      {itens.map((item, i) => (
        <div key={i} className="group flex h-10 items-center gap-3 rounded-xl border border-white/[0.12] bg-white/[0.06] pl-3.5 pr-2 transition-colors focus-within:border-[#6829c0]">
          <span className="h-4 w-4 shrink-0 rounded-full border border-white/20" aria-hidden />
          <input
            value={item}
            onChange={(e) => onChange(itens.map((x, j) => (j === i ? e.target.value : x)))}
            onBlur={(e) => !e.target.value.trim() && onChange(itens.filter((_, j) => j !== i))}
            onKeyDown={(e) => {
              if (e.key === "Enter") { e.preventDefault(); campoNovo.current?.focus(); }
            }}
            aria-label={`Item ${i + 1}`}
            className="min-w-0 flex-1 !bg-transparent !border-0 !shadow-none !p-0 !h-auto text-sm text-white outline-none"
          />
          <button
            type="button"
            onClick={() => onChange(itens.filter((_, j) => j !== i))}
            className="shrink-0 text-white/40 opacity-0 transition-all hover:text-white/70 group-hover:opacity-100 focus:opacity-100"
            title="Remover item"
          >
            <CloseCircle size={16} />
          </button>
        </div>
      ))}
      <div className="flex h-10 items-center gap-3 rounded-xl border border-white/[0.12] bg-white/[0.06] px-3 transition-colors focus-within:border-[#6829c0]">
        <Add size={18} className="shrink-0 text-[#6829c0]" />
        <input
          ref={campoNovo}
          value={novo}
          onChange={(e) => setNovo(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); adicionar(); }
          }}
          onBlur={adicionar}
          placeholder={itens.length ? "Adicionar outro item" : "Adicionar item"}
          className="min-w-0 flex-1 !bg-transparent !border-0 !shadow-none !p-0 !h-auto text-sm text-white placeholder:text-white/40 outline-none"
        />
      </div>
      {itens.length === 0 && <p className="px-1 text-xs text-white/40">Enter adiciona e já abre o próximo.</p>}
    </div>
  );
}
