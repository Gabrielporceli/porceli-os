import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

/** Meta de faturamento do mês enquanto ninguém definiu outra no card. */
const META_PADRAO = 20000;

/**
 * Meta de faturamento do mês, editável no card do Dashboard. Fica no perfil do
 * usuário (user_metadata), então vale no computador e no celular.
 */
export function useMetaMensal() {
  const { user } = useAuth();
  const [salva, setSalva] = useState<number | null>(null);
  const meta = salva ?? (Number(user?.user_metadata?.meta_faturamento_mes) || META_PADRAO);

  const salvar = async (valor: number) => {
    const anterior = salva;
    setSalva(valor);
    const { error } = await supabase.auth.updateUser({ data: { meta_faturamento_mes: valor } });
    if (error) {
      setSalva(anterior);
      toast.error("Não consegui salvar a meta. Tente de novo.");
    }
  };

  return { meta, salvar };
}
