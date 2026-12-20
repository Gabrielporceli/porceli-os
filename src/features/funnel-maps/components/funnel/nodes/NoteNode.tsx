import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';
import { X } from 'lucide-react';
import { Stickynote } from 'iconsax-react';
import type { NoteNodeData } from '../../../types/funnel';
import { useFunnelActions } from '../funnelContext';

type NoteNodeProps = NodeProps & { data: NoteNodeData };

function NoteNodeImpl({ id, data }: NoteNodeProps) {
  const { updateNodeData, deleteNode } = useFunnelActions();

  return (
    <div className="group flex h-40 w-56 flex-col overflow-hidden rounded-2xl bg-[#343133] shadow-lg shadow-black/40">
      <div className="flex items-center gap-1.5 bg-white/10 px-3.5 pt-3">
        <Stickynote size={13} className="text-white/50" />
        <span className="flex-1 text-[11px] font-bold uppercase tracking-widest text-white/50">Nota</span>
        <button
          type="button"
          onClick={() => deleteNode(id)}
          className="text-white/50 opacity-0 transition-opacity hover:text-red-400 group-hover:opacity-100"
          title="Remover"
        >
          <X size={13} />
        </button>
      </div>
      <textarea
        value={data.text}
        onChange={(e) => updateNodeData(id, { text: e.target.value })}
        placeholder="Escreva uma anotação…"
        className="nodrag nopan flex-1 resize-none bg-white/10 px-3.5 pb-3 pt-2 text-xs text-white outline-none placeholder:text-white/50"
      />
    </div>
  );
}

export const NoteNode = memo(NoteNodeImpl);
