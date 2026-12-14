import { useRef, useState } from "react";
import { Add, CloseCircle } from "iconsax-react";

/**
 * Checklist da atividade nova, item a item: escreve no campo "Adicionar item" e
 * Enter (ou o +) põe na lista; cada item pode ser corrigido ou removido. Vira
 * "to-do" dentro da tarefa do Notion.
 */
export function EditorChecklist({
  itens, onChange, compacto = false,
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

  const altura = compacto ? "h-9" : "h-10";
  return (
    <div className="space-y-1.5">
      {itens.map((item, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="h-4 w-4 shrink-0 rounded border border-white/25" aria-hidden />
          <input
            value={item}
            onChange={(e) => onChange(itens.map((x, j) => (j === i ? e.target.value : x)))}
            onBlur={(e) => !e.target.value.trim() && onChange(itens.filter((_, j) => j !== i))}
            onKeyDown={(e) => {
              if (e.key === "Enter") { e.preventDefault(); campoNovo.current?.focus(); }
            }}
            aria-label={`Item ${i + 1}`}
            className={`w-full bg-white/[0.03] border border-white/[0.06] focus:border-white/40 text-white text-sm ${altura} rounded-xl px-3 transition-all outline-none`}
          />
          <button
            type="button"
            onClick={() => onChange(itens.filter((_, j) => j !== i))}
            className="shrink-0 text-white/30 transition-colors hover:text-white/70"
            title="Remover item"
          >
            <CloseCircle size={16} />
          </button>
        </div>
      ))}
      <div className="flex items-center gap-2">
        <Add size={16} className="shrink-0 text-white/35" />
        <input
          ref={campoNovo}
          value={novo}
          onChange={(e) => setNovo(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); adicionar(); }
          }}
          onBlur={adicionar}
          placeholder={itens.length ? "Adicionar outro item" : "Adicionar item (Enter para o próximo)"}
          className={`w-full bg-white/[0.03] border border-white/[0.05] focus:border-white/40 text-white placeholder:text-white/30 text-sm ${altura} rounded-xl px-3 transition-all outline-none`}
        />
      </div>
    </div>
  );
}
