
import { Input } from "@/components/ui/input";
import { LiquidGlassButton } from "@/components/ui/liquid-glass-button";
import { Filter, SearchNormal1 } from 'iconsax-react';
import { motion } from "framer-motion";

interface ClientsSearchProps {
  searchTerm: string;
  onSearchChange: (value: string) => void;
  onFiltersOpen: () => void;
  onNewClient: () => void;
}

export function ClientsSearch({ searchTerm, onSearchChange, onFiltersOpen, onNewClient }: ClientsSearchProps) {
  return (
    <div className="flex flex-col md:flex-row gap-4">
      <div className="relative flex-1">
        <SearchNormal1 className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-white/50" />
        <Input
          placeholder="Buscar clientes..."
          className="pl-10 bg-white/[0.03] border-white/[0.06] text-white placeholder:text-white/50 h-11 rounded-xl transition-all"
          value={searchTerm}
          onChange={(e) => onSearchChange(e.target.value)}
        />
      </div>
      <div className="flex gap-3">
        <motion.div>
          <LiquidGlassButton
            onClick={onFiltersOpen}
            className="h-11 px-6 text-xs font-bold uppercase tracking-widest"
          >
            <Filter className="w-4 h-4" />
            Filtros
          </LiquidGlassButton>
        </motion.div>
        <motion.div>
          <LiquidGlassButton
            tint="primary"
            onClick={onNewClient}
            className="h-11 px-6 text-xs font-bold uppercase tracking-widest"
          >
            Novo Cliente
          </LiquidGlassButton>
        </motion.div>
      </div>
    </div>
  );
}
