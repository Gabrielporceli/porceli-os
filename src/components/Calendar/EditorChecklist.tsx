import { useRef, useState } from "react";
import { CloseCircle } from "iconsax-react";
import { GripVertical } from "lucide-react";
import { Reorder, useDragControls } from "framer-motion";

/**
 * Checklist da atividade nova, item a item: escreve no campo "Adicionar item" e
 * Enter (ou o +) põe na lista; cada item pode ser corrigido ou removido. Vira
 * "to-do" dentro da tarefa do Notion. Arrastar pela alça (os pontinhos à
 * esquerda) muda a ordem.
 */
export function EditorChecklist({
  itens, onChange,
}: { itens: string[]; onChange: (itens: string[]) => void; compacto?: boolean }) {
  const [novo, setNovo] = useState("");
  const campoNovo = useRef<HTMLInputElement>(null);
  // Chave estável de cada item, para o arrasto não confundir as linhas.
  const seq = useRef(0);
  const ids = useRef<number[]>([]);
  while (ids.current.length < itens.length) ids.current.push(++seq.current);
  if (ids.current.length > itens.length) ids.current = ids.current.slice(0, itens.length);

  const remover = (i: number) => {
    ids.current = ids.current.filter((_, j) => j !== i);
    onChange(itens.filter((_, j) => j !== i));
  };

  const reordenar = (novaOrdem: number[]) => {
    const texto = new Map(ids.current.map((id, j) => [id, itens[j]]));
    ids.current = novaOrdem;
    onChange(novaOrdem.map((id) => texto.get(id) ?? ""));
  };

  const adicionar = () => {
    const t = novo.trim();
    if (!t) return;
    onChange([...itens, t]);
    setNovo("");
    campoNovo.current?.focus();
  };

  return (
    <div className="space-y-1.5">
      <Reorder.Group as="div" axis="y" values={ids.current} onReorder={reordenar} className="space-y-1.5">
        {ids.current.map((id, i) => (
          <LinhaItem
            key={id}
            id={id}
            n={i + 1}
            valor={itens[i] ?? ""}
            onMudar={(v) => onChange(itens.map((x, j) => (j === i ? v : x)))}
            onRemover={() => remover(i)}
            onEnter={() => campoNovo.current?.focus()}
          />
        ))}
      </Reorder.Group>
      <div className="flex h-10 items-center gap-3 rounded-xl campo-vidro bg-white/[0.06] px-3">
        <input
          ref={campoNovo}
          value={novo}
          onChange={(e) => setNovo(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); adicionar(); }
          }}
          onBlur={adicionar}
          placeholder={itens.length ? "Adicionar outro item" : "Adicionar item"}
          className="min-w-0 flex-1 !bg-transparent !border-0 !shadow-none !p-0 !h-auto text-sm text-white placeholder:text-white/50 outline-none"
        />
      </div>
      {itens.length === 0 && <p className="px-1 text-xs text-white/50">Enter adiciona e já abre o próximo.</p>}
    </div>
  );
}

/** Uma linha do checklist: a alça arrasta, o texto continua editável. */
function LinhaItem({
  id, n, valor, onMudar, onRemover, onEnter,
}: { id: number; n: number; valor: string; onMudar: (v: string) => void; onRemover: () => void; onEnter: () => void }) {
  const controles = useDragControls();
  return (
    <Reorder.Item
      as="div"
      value={id}
      dragListener={false}
      dragControls={controles}
      whileDrag={{ scale: 1.02, boxShadow: "0 12px 30px rgba(0,0,0,0.35)", zIndex: 10 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="group relative flex h-10 items-center gap-2 rounded-xl campo-vidro bg-white/[0.06] pl-1.5 pr-2"
    >
      <button
        type="button"
        onPointerDown={(e) => { e.preventDefault(); controles.start(e); }}
        className="flex h-8 w-5 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-white/30 transition-colors hover:text-white/70 active:cursor-grabbing"
        title="Arrastar para mudar a ordem"
        aria-label={`Mover item ${n}`}
      >
        <GripVertical size={14} />
      </button>
      <span className="h-4 w-4 shrink-0 rounded-[30%] bg-white/10" aria-hidden />
      <input
        value={valor}
        onChange={(e) => onMudar(e.target.value)}
        onBlur={(e) => !e.target.value.trim() && onRemover()}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); onEnter(); }
        }}
        aria-label={`Item ${n}`}
        className="ml-1 min-w-0 flex-1 !bg-transparent !border-0 !shadow-none !p-0 !h-auto text-sm text-white outline-none"
      />
      <button
        type="button"
        onClick={onRemover}
        className="shrink-0 text-white/50 opacity-0 transition-all hover:text-white/70 group-hover:opacity-100 focus:opacity-100 [@media(hover:none)]:opacity-100"
        title="Remover item"
      >
        <CloseCircle size={16} />
      </button>
    </Reorder.Item>
  );
}
