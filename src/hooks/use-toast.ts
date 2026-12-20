import { toast as sonner } from "sonner";

/**
 * Avisos do sistema, no formato { title, description, variant }.
 *
 * Quem desenha é o sonner (ui/sonner), o único montado no App. Antes este arquivo
 * era o toast do shadcn, que não estava montado: 65 avisos nunca apareciam.
 */
interface Aviso {
  title: string;
  description?: string;
  /** Sem nada = deu certo. "carregando" fica na tela até outro aviso com o mesmo `id`. */
  variant?: "destructive" | "carregando";
  /** Avisos com o mesmo id se substituem. Padrão: o próprio texto, então o mesmo aviso nunca se repete. */
  id?: string;
}

const GENERICO = /^(erro|sucesso)$/i;

export function toast({ title, description, variant, id }: Aviso) {
  // "Erro"/"Sucesso" não dizem nada que o ícone já não diga: a frase vira o título.
  const semTitulo = GENERICO.test(title) && !!description;
  const texto = semTitulo ? description : title;
  const opcoes = {
    id: id ?? texto,
    description: semTitulo ? undefined : description,
    duration: variant === "carregando" ? Infinity : variant === "destructive" ? 6000 : 4000,
  };
  if (variant === "destructive") sonner.error(texto, opcoes);
  else if (variant === "carregando") sonner.loading(texto, opcoes);
  else sonner.success(texto, opcoes);
}

const avisos = { toast };
export const useToast = () => avisos;
