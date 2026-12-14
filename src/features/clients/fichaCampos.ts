/**
 * Ficha do cliente: as perguntas, num lugar só.
 *
 * Usado pela tela (modal no cadastro), pelo formulário público que o dono do
 * negócio responde e pelas Edge Functions (link público e MCP dos agentes).
 * Por isso é TypeScript puro, sem `@/` e sem React: as funções importam este
 * arquivo pelo caminho relativo.
 *
 * A agência atende de tudo (hamburgueria, clínica, dropshipping, infoproduto,
 * imobiliária…). O que muda as perguntas não é o nicho, é o MODELO DE NEGÓCIO:
 * a primeira pergunta escolhe o modelo, e cada campo diz em quais modelos
 * aparece (`modelos`; sem a lista, aparece para todos).
 *
 * As perguntas são para o DONO responder: "de cada R$ 100 vendidos, quanto
 * sobra?" em vez de "margem de lucro". O `rotulo` é o nome curto, para a tela
 * da agência e para os agentes.
 */
export type TipoCampo = "texto" | "longo" | "reais" | "percentual" | "numero" | "simnao" | "escolha";

export type ModeloNegocio = "local" | "servico" | "ecommerce" | "infoproduto" | "alto_valor" | "b2b" | "recorrente";

export const MODELOS: { valor: ModeloNegocio; rotulo: string; exemplo: string }[] = [
  { valor: "local", rotulo: "Negócio local", exemplo: "atende ou entrega na região: hamburgueria, pizzaria, loja física" },
  { valor: "servico", rotulo: "Serviço com agendamento", exemplo: "clínica, estética, consultório, academia, consultoria" },
  { valor: "ecommerce", rotulo: "Venda online com entrega", exemplo: "loja virtual, farmácia online, dropshipping: vende pela internet e envia" },
  { valor: "infoproduto", rotulo: "Infoproduto", exemplo: "curso, mentoria, e-book, comunidade" },
  { valor: "alto_valor", rotulo: "Venda de alto valor", exemplo: "imóveis, carros, móveis planejados, energia solar" },
  { valor: "b2b", rotulo: "Venda para empresas (B2B)", exemplo: "serviço ou produto vendido para outras empresas" },
  { valor: "recorrente", rotulo: "Assinatura / mensalidade", exemplo: "provedor de internet, academia, escola, software, plano" },
];

export interface CampoFicha {
  chave: string;
  rotulo: string;
  pergunta: string;
  tipo: TipoCampo;
  exemplo?: string;
  /** Em quais modelos o campo aparece. Sem a lista: em todos. */
  modelos?: ModeloNegocio[];
  /** Só para `escolha`. */
  opcoes?: { valor: string; rotulo: string }[];
}

export interface BlocoFicha {
  titulo: string;
  campos: CampoFicha[];
}

const LOCAIS: ModeloNegocio[] = ["local", "servico", "alto_valor"];
// Quem cobra mensalidade não "recompra": o lugar da recompra é o bloco Assinatura (cancelamento e payback).
const COMPRA_AVULSA: ModeloNegocio[] = ["local", "servico", "ecommerce", "infoproduto", "alto_valor", "b2b"];

// 21/11/2026: saíram "Assuntos proibidos" (repetia "Não pode prometer") e "Palavras a evitar" (o dono não
// sabe responder; vira observação). As colunas ficam no banco com as respostas antigas.
export const BLOCOS_FICHA: BlocoFicha[] = [
  {
    titulo: "Modelo de negócio",
    campos: [
      {
        chave: "modelo_negocio", rotulo: "Modelo de negócio", tipo: "escolha",
        pergunta: "Qual destes descreve melhor como você vende?",
        opcoes: MODELOS.map((m) => ({ valor: m.valor, rotulo: `${m.rotulo} (${m.exemplo})` })),
      },
    ],
  },
  {
    titulo: "Negócio",
    campos: [
      { chave: "nicho", rotulo: "Nicho", pergunta: "Qual é o ramo do seu negócio?", tipo: "texto", exemplo: "Delivery, saúde, imobiliária, moda…" },
      { chave: "subnicho", rotulo: "Subnicho", pergunta: "E, dentro dele, o que exatamente vocês fazem?", tipo: "texto", exemplo: "Hamburgueria artesanal, curso de oratória cristã…" },
      { chave: "cidade", rotulo: "Cidade", pergunta: "Em que cidade fica o negócio?", tipo: "texto" },
      { chave: "raio_atendimento", rotulo: "Raio de atendimento", pergunta: "Até onde vocês atendem ou entregam?", tipo: "texto", exemplo: "Até 8 km, bairros X e Y, a cidade toda…", modelos: LOCAIS },
      { chave: "tempo_mercado", rotulo: "Tempo de mercado", pergunta: "Há quanto tempo o negócio existe?", tipo: "texto" },
    ],
  },
  {
    titulo: "Canais",
    campos: [
      { chave: "instagram", rotulo: "Instagram", pergunta: "Qual é o @ do Instagram do negócio?", tipo: "texto", exemplo: "@seunegocio" },
      { chave: "site", rotulo: "Site", pergunta: "Tem site ou página de vendas? Qual o endereço?", tipo: "texto", exemplo: "www.seunegocio.com.br" },
      { chave: "canais_venda", rotulo: "Onde vende", pergunta: "Por onde você vende hoje?", tipo: "texto", exemplo: "WhatsApp, Instagram, loja física, site, iFood…" },
      { chave: "outros_canais", rotulo: "Outros canais", pergunta: "Está em outros canais? (Google Meu Negócio, TikTok, iFood, YouTube…)", tipo: "longo" },
      {
        chave: "autoriza_analise_canais", rotulo: "Autoriza análise dos canais", tipo: "simnao",
        pergunta: "Podemos usar o seu Instagram, site e anúncios como fonte de informações sobre a sua marca, para melhorar seus anúncios?",
      },
    ],
  },
  {
    // Mercado (14/12/2026): base da análise de mercado de todo cliente.
    titulo: "Mercado",
    campos: [
      { chave: "regioes_atendidas", rotulo: "Cidades e regiões", pergunta: "Quais cidades e regiões vocês atendem? Em qual delas vendem mais?", tipo: "longo", exemplo: "Cuiabá (70% das vendas), Várzea Grande, Sinop…" },
      { chave: "concorrentes", rotulo: "Concorrentes", pergunta: "Quem são seus 3 principais concorrentes? O que cada um faz melhor ou pior que você, e quanto cobram?", tipo: "longo" },
      { chave: "sazonalidade", rotulo: "Épocas fortes e fracas", pergunta: "Em que meses ou épocas do ano você vende mais? E menos?", tipo: "longo", exemplo: "Dezembro forte, fevereiro fraco, volta às aulas…" },
    ],
  },
  {
    // A margem bruta aberta em partes (21/11/2026): o dono raramente sabe a margem de cabeça, mas sabe quanto
    // custa o produto, o imposto e a taxa da maquininha. Com qualquer parte preenchida, o banco calcula a
    // margem bruta = 100 − soma das partes (gatilho ficha_calcula_margem) e a pergunta direta vira reserva.
    titulo: "Custos de cada venda",
    campos: [
      { chave: "custo_produto_percentual", rotulo: "Custo do produto", pergunta: "De cada R$ 100 vendidos, quanto vai para o produto em si? (ingredientes, mercadoria, matéria-prima, material do serviço)", tipo: "percentual", exemplo: "Ex.: 32 (se gasta R$ 32)" },
      { chave: "custo_embalagem_percentual", rotulo: "Embalagem", pergunta: "E em embalagem? (caixa, sacola, sachês, etiqueta)", tipo: "percentual", exemplo: "Ex.: 5", modelos: ["local", "ecommerce"] },
      { chave: "impostos_percentual", rotulo: "Imposto sobre a venda", pergunta: "Quanto vai de imposto sobre o que você vende? (no Simples, a alíquota da sua faixa)", tipo: "percentual", exemplo: "Ex.: 6" },
      { chave: "taxas_venda_percentual", rotulo: "Taxas para vender", pergunta: "Quanto vai em taxas para vender e receber? (maquininha, Pix, comissão do iFood, da plataforma ou do gateway)", tipo: "percentual", exemplo: "Ex.: 4" },
      { chave: "custo_entrega_percentual", rotulo: "Entrega", pergunta: "Quanto a entrega custa a mais do que o cliente paga de taxa? (motoboy, frete grátis)", tipo: "percentual", exemplo: "Ex.: 3 (0 se o cliente paga tudo)", modelos: ["local", "ecommerce"] },
      { chave: "comissao_percentual", rotulo: "Comissão de venda", pergunta: "Quanto vai em comissão de vendedor, corretor ou afiliado?", tipo: "percentual", exemplo: "Ex.: 5", modelos: ["servico", "alto_valor", "b2b", "infoproduto", "recorrente"] },
    ],
  },
  {
    // Custo fixo (21/11/2026): sem ele o "equilíbrio" da régua só paga o custo de cada venda, e o negócio pode
    // ter prejuízo no mês com o anúncio "no verde". Com o faturamento, vira % e sai da margem.
    titulo: "Custos fixos",
    campos: [
      { chave: "custo_fixo_mensal", rotulo: "Custo fixo por mês", pergunta: "Quanto você gasta por mês com o que paga mesmo sem vender nada? (aluguel, salários, contas, sistemas, contador)", tipo: "reais", exemplo: "Ex.: 8000" },
      { chave: "faturamento_mensal", rotulo: "Faturamento por mês", pergunta: "Quanto o negócio fatura num mês normal?", tipo: "reais", exemplo: "Ex.: 40000" },
    ],
  },
  {
    titulo: "Números",
    campos: [
      { chave: "ticket_mediano", rotulo: "Ticket mediano", pergunta: "Quanto um cliente costuma gastar numa compra? (se é mensalidade, o valor médio por mês)", tipo: "reais", exemplo: "Ex.: 80" },
      // Margem BRUTA, antes do marketing: é a que entra no CPL máximo e no ROAS/MER de equilíbrio. A pergunta
      // antiga ("quanto sobra depois de pagar os custos") puxava a margem líquida, bem menor, e fazia campanha
      // boa parecer prejuízo.
      { chave: "margem_percentual", rotulo: "Margem bruta", pergunta: "Só se não souber separar os custos acima: de cada R$ 100 vendidos, quanto sobra depois de pagar o produto, os impostos, as taxas e a entrega, sem contar o marketing? (com os custos preenchidos, ela é calculada sozinha)", tipo: "percentual", exemplo: "Ex.: 40 (se sobram R$ 40)" },
      { chave: "lucro_atual_percentual", rotulo: "Lucro atual", pergunta: "E hoje, de cada R$ 100 que entram, quanto vira lucro no fim do mês, depois de pagar tudo (aluguel, salários, marketing)?", tipo: "percentual", exemplo: "Ex.: 12 (se sobram R$ 12)" },
      { chave: "conversao_percentual", rotulo: "Conversão lead → venda", pergunta: "De cada 10 pessoas interessadas (que chamam no WhatsApp ou entram na página de vendas), quantas compram?", tipo: "percentual", exemplo: "Ex.: 3 de 10 → 30" },
      { chave: "meta_mensal", rotulo: "Meta do mês", pergunta: "Qual é a sua meta por mês? (vendas, pedidos ou faturamento)", tipo: "texto" },
      { chave: "capacidade_diaria", rotulo: "Capacidade por dia", pergunta: "Quantos pedidos ou atendimentos vocês dão conta por dia?", tipo: "texto", modelos: ["local", "servico"] },
    ],
  },
  {
    // LTV traduzido para o dono: quantos voltam, quantas vezes compram, de quanto em quanto tempo. O LTV em reais
    // (ticket × compras por cliente) é calculado, não perguntado.
    titulo: "Recompra",
    campos: [
      { chave: "recompra_percentual", rotulo: "Recompra", pergunta: "De cada 10 clientes que compram, quantos voltam a comprar?", tipo: "percentual", exemplo: "Ex.: 4 de 10 → 40", modelos: COMPRA_AVULSA },
      { chave: "compras_por_cliente", rotulo: "Compras por cliente", pergunta: "Somando tudo, quantas vezes um cliente costuma comprar de você?", tipo: "numero", exemplo: "Ex.: 3", modelos: COMPRA_AVULSA },
      { chave: "intervalo_recompra", rotulo: "Intervalo de recompra", pergunta: "Quem volta, volta depois de quanto tempo?", tipo: "texto", exemplo: "Toda semana, a cada 2 meses, uma vez por ano…", modelos: COMPRA_AVULSA },
    ],
  },
  {
    // Assinatura (14/12/2026): para quem cobra mensalidade, o que importa é quanto tempo o cliente fica e em quantos
    // meses ele se paga. O custo máximo por cliente novo (ticket × margem × meses − ativação) é calculado.
    titulo: "Assinatura",
    campos: [
      { chave: "clientes_ativos", rotulo: "Clientes ativos", pergunta: "Quantos clientes pagam a mensalidade hoje?", tipo: "numero", exemplo: "Ex.: 4000", modelos: ["recorrente"] },
      { chave: "churn_mensal_percentual", rotulo: "Cancelamento por mês", pergunta: "De cada 100 clientes, quantos cancelam por mês?", tipo: "percentual", exemplo: "Ex.: 2", modelos: ["recorrente"] },
      { chave: "custo_ativacao", rotulo: "Custo para ativar um cliente", pergunta: "Quanto custa colocar um cliente novo para funcionar? (instalação, equipamento, técnico, comissão)", tipo: "reais", exemplo: "Ex.: 350", modelos: ["recorrente"] },
      { chave: "payback_meta_meses", rotulo: "Meta de payback", pergunta: "Em quantos meses, no máximo, um cliente novo precisa se pagar?", tipo: "numero", exemplo: "Ex.: 8", modelos: ["recorrente"] },
    ],
  },
  {
    titulo: "Oferta",
    campos: [
      { chave: "oferta_principal", rotulo: "Oferta principal", pergunta: "Qual produto ou serviço você mais quer vender?", tipo: "longo" },
      { chave: "preco_oferta", rotulo: "Preço da oferta", pergunta: "Quanto custa?", tipo: "texto" },
      { chave: "promocao_atual", rotulo: "Promoção atual", pergunta: "Tem alguma promoção ou condição especial agora?", tipo: "longo" },
      { chave: "diferenciais", rotulo: "Diferenciais", pergunta: "O que você tem que os concorrentes não têm?", tipo: "longo" },
      { chave: "por_que_compram", rotulo: "Por que compram", pergunta: "Por que os clientes escolhem você? O que eles mais elogiam?", tipo: "longo" },
    ],
  },
  {
    titulo: "Serviço com agendamento",
    campos: [
      { chave: "servico_carro_chefe", rotulo: "Serviço carro-chefe", pergunta: "Qual serviço ou procedimento traz mais clientes?", tipo: "longo", modelos: ["servico"] },
      { chave: "capacidade_agenda", rotulo: "Agenda", pergunta: "Quantos horários livres vocês têm por semana para clientes novos?", tipo: "texto", modelos: ["servico"] },
      { chave: "comparecimento", rotulo: "Comparecimento", pergunta: "De cada 10 agendados, quantos realmente aparecem?", tipo: "texto", modelos: ["servico"] },
      { chave: "etapas_fechamento", rotulo: "Etapas até fechar", pergunta: "Como o cliente fecha? (avaliação gratuita, consulta, orçamento…)", tipo: "longo", modelos: ["servico"] },
    ],
  },
  {
    titulo: "Loja online",
    campos: [
      { chave: "plataforma_loja", rotulo: "Plataforma da loja", pergunta: "Em qual plataforma está a loja? (Shopify, Nuvemshop, Yampi…)", tipo: "texto", modelos: ["ecommerce"] },
      { chave: "produto_carro_chefe", rotulo: "Produto carro-chefe", pergunta: "Qual produto mais vende? E qual dá mais lucro?", tipo: "longo", modelos: ["ecommerce"] },
      { chave: "prazo_entrega", rotulo: "Prazo de entrega", pergunta: "Em quanto tempo o pedido chega no cliente?", tipo: "texto", modelos: ["ecommerce"] },
      { chave: "politica_frete", rotulo: "Frete", pergunta: "Como funciona o frete? (grátis acima de…, pago, por região)", tipo: "texto", modelos: ["ecommerce"] },
    ],
  },
  {
    titulo: "Infoproduto",
    campos: [
      { chave: "plataforma_venda", rotulo: "Plataforma de venda", pergunta: "Por qual plataforma você vende? (Hotmart, Kiwify, Eduzz…)", tipo: "texto", modelos: ["infoproduto"] },
      { chave: "formato_produto", rotulo: "Formato", pergunta: "O que é o produto? (curso gravado, mentoria, e-book, comunidade…)", tipo: "texto", modelos: ["infoproduto"] },
      { chave: "funil_venda", rotulo: "Funil", pergunta: "Como você vende? (venda direta/perpétuo, lançamento, VSL, webinário, aplicação)", tipo: "longo", modelos: ["infoproduto"] },
      { chave: "ofertas_adicionais", rotulo: "Order bump e upsell", pergunta: "Tem order bump, upsell ou outros produtos depois da compra? Quais e quanto custam?", tipo: "longo", modelos: ["infoproduto"] },
      { chave: "garantia", rotulo: "Garantia", pergunta: "Qual é a garantia? Quantos pedem reembolso?", tipo: "texto", modelos: ["infoproduto"] },
      { chave: "afiliados", rotulo: "Afiliados", pergunta: "Trabalha com afiliados ou coprodutores?", tipo: "texto", modelos: ["infoproduto"] },
    ],
  },
  {
    titulo: "Venda consultiva",
    campos: [
      { chave: "tipo_produto", rotulo: "Produto", pergunta: "O que exatamente vocês vendem? (tipos de imóvel, modelos, serviços)", tipo: "longo", modelos: ["alto_valor", "b2b"] },
      { chave: "faixa_preco", rotulo: "Faixa de preço", pergunta: "Qual a faixa de preço do que vocês vendem?", tipo: "texto", modelos: ["alto_valor", "b2b"] },
      { chave: "ciclo_venda", rotulo: "Ciclo de venda", pergunta: "Do primeiro contato até fechar, quanto tempo costuma levar?", tipo: "texto", modelos: ["alto_valor", "b2b"] },
      { chave: "equipe_vendas", rotulo: "Equipe comercial", pergunta: "Quem atende e negocia? (corretores, vendedores, você)", tipo: "texto", modelos: ["alto_valor", "b2b"] },
      { chave: "decisor", rotulo: "Quem decide", pergunta: "Na empresa que compra, quem decide? (dono, gerente, setor)", tipo: "texto", modelos: ["b2b"] },
    ],
  },
  {
    titulo: "Público",
    campos: [
      { chave: "publico_ideal", rotulo: "Cliente ideal", pergunta: "Quem é o seu melhor cliente? (idade, região, o que procura)", tipo: "longo" },
      { chave: "publico_nao_ideal", rotulo: "Quem não é cliente", pergunta: "Para quem você NÃO quer vender ou não atende?", tipo: "longo" },
    ],
  },
  {
    titulo: "Atendimento",
    campos: [
      { chave: "horario_atendimento", rotulo: "Horário", pergunta: "Qual é o horário de atendimento?", tipo: "texto" },
      { chave: "quem_atende", rotulo: "Quem atende", pergunta: "Quem responde os clientes no WhatsApp ou no suporte?", tipo: "texto" },
      { chave: "tempo_resposta", rotulo: "Tempo de resposta", pergunta: "Em quanto tempo vocês costumam responder uma mensagem?", tipo: "texto" },
    ],
  },
  {
    titulo: "Restrições",
    campos: [
      { chave: "restricoes", rotulo: "Não pode prometer", pergunta: "O que NÃO pode ser prometido ou mostrado nos anúncios?", tipo: "longo" },
      { chave: "regras_conselho", rotulo: "Regras do conselho", pergunta: "Seu ramo tem regras de conselho profissional (CRM, CRO, OAB, CRECI…)? Quais?", tipo: "longo" },
    ],
  },
  {
    // Posicionamento (14/12/2026): base do guia de posicionamento e conteúdo de todo cliente.
    titulo: "Posicionamento",
    campos: [
      { chave: "historia", rotulo: "História", pergunta: "Como o negócio começou? Quem fundou e por quê?", tipo: "longo" },
      { chave: "quem_aparece", rotulo: "Quem aparece nos vídeos", pergunta: "Quem pode aparecer nos vídeos e falar pela marca? (você, sócio, equipe)", tipo: "texto" },
      { chave: "frequencia_gravacao", rotulo: "Gravação", pergunta: "Quantas vezes por semana dá para gravar conteúdo? Quem grava e edita hoje?", tipo: "texto" },
      { chave: "perfis_referencia", rotulo: "Perfis de referência", pergunta: "Que perfis do Instagram você admira, do seu ramo ou de fora dele?", tipo: "longo", exemplo: "@perfil1, @perfil2" },
      { chave: "objecoes", rotulo: "Dúvidas antes de comprar", pergunta: "Quais dúvidas ou medos o cliente tem antes de comprar? O que mais perguntam?", tipo: "longo" },
      { chave: "reclamacoes_concorrentes", rotulo: "Reclamações dos concorrentes", pergunta: "Do que os clientes mais reclamam dos seus concorrentes?", tipo: "longo" },
      { chave: "provas", rotulo: "Provas", pergunta: "O que você já tem para provar que é bom? (depoimentos, números, prêmios, antes e depois)", tipo: "longo" },
      { chave: "identidade_visual", rotulo: "Identidade visual", pergunta: "Tem logo, cores definidas ou manual de marca? Onde estão os arquivos?", tipo: "texto" },
    ],
  },
  {
    titulo: "Marca",
    campos: [
      { chave: "tom_de_voz", rotulo: "Tom de voz", pergunta: "Como vocês falam com os clientes? (formal, descontraído, com gírias…)", tipo: "longo" },
      { chave: "palavras_usar", rotulo: "Palavras que usam", pergunta: "Palavras ou expressões que a marca gosta de usar", tipo: "texto" },
      { chave: "observacoes", rotulo: "Observações", pergunta: "Tem mais alguma coisa que a agência precisa saber?", tipo: "longo" },
    ],
  },
];

export const CAMPOS_FICHA: CampoFicha[] = BLOCOS_FICHA.flatMap((b) => b.campos);
export const CHAVES_FICHA: string[] = CAMPOS_FICHA.map((c) => c.chave);
export const CHAVES_NUMERICAS = new Set(CAMPOS_FICHA.filter((c) => c.tipo === "reais" || c.tipo === "percentual" || c.tipo === "numero").map((c) => c.chave));
export const CHAVES_SIMNAO = new Set(CAMPOS_FICHA.filter((c) => c.tipo === "simnao").map((c) => c.chave));

/** O campo aparece para este modelo? Sem modelo escolhido, só os comuns a todos. */
export function campoVisivel(c: CampoFicha, modelo: unknown): boolean {
  if (!c.modelos) return true;
  return typeof modelo === "string" && (c.modelos as string[]).includes(modelo);
}

/**
 * Nicho do cliente (tabela `nichos`): as perguntas próprias daquele mercado, escolhido no cadastro. As respostas ficam
 * em `client_fichas.respostas_nicho`; na tela e no formulário as chaves levam o prefixo `nicho.` para não colidir com
 * as da ficha comum.
 */
export interface NichoFicha {
  slug: string;
  nome: string;
  perguntas: unknown;
  conteudo_url?: string | null;
  analise?: string | null;
}

export const PREFIXO_NICHO = "nicho.";
const TIPOS: TipoCampo[] = ["texto", "longo", "reais", "percentual", "numero", "simnao", "escolha"];

/** As perguntas do nicho como campos da ficha (pergunta malformada no banco é ignorada). */
export function camposDoNicho(nicho: NichoFicha | null | undefined): CampoFicha[] {
  if (!nicho || !Array.isArray(nicho.perguntas)) return [];
  return (nicho.perguntas as Record<string, unknown>[])
    .filter((p) => p && /^[a-z0-9_]+$/.test(String(p.chave ?? "")) && String(p.pergunta ?? "").trim())
    .map((p) => ({
      chave: `${PREFIXO_NICHO}${p.chave}`,
      rotulo: String(p.rotulo ?? p.chave),
      pergunta: String(p.pergunta),
      tipo: TIPOS.includes(p.tipo as TipoCampo) ? (p.tipo as TipoCampo) : "texto",
      exemplo: p.exemplo ? String(p.exemplo) : undefined,
      opcoes: Array.isArray(p.opcoes) ? (p.opcoes as { valor: string; rotulo: string }[]) : undefined,
    }));
}

/**
 * Os blocos com os campos do modelo e, logo depois de "Negócio", o bloco do nicho; bloco que fica vazio some.
 */
export function blocosDoModelo(modelo: unknown, nicho?: NichoFicha | null): BlocoFicha[] {
  const base = BLOCOS_FICHA
    .map((b) => ({ ...b, campos: b.campos.filter((c) => campoVisivel(c, modelo)) }))
    .filter((b) => b.campos.length > 0);
  const doNicho = camposDoNicho(nicho);
  if (!doNicho.length) return base;
  const i = base.findIndex((b) => b.titulo === "Negócio");
  base.splice(i < 0 ? base.length : i + 1, 0, { titulo: nicho!.nome, campos: doNicho });
  return base;
}

/** Ficha do banco com as respostas do nicho "achatadas" (chave `nicho.xxx`), como a tela usa. */
export function achatarFicha(f: Record<string, unknown> | null | undefined): Record<string, unknown> {
  if (!f) return {};
  const saida: Record<string, unknown> = { ...f };
  const r = f.respostas_nicho;
  if (r && typeof r === "object" && !Array.isArray(r)) {
    for (const [k, v] of Object.entries(r as Record<string, unknown>)) saida[`${PREFIXO_NICHO}${k}`] = v;
  }
  return saida;
}

export function rotuloDoModelo(modelo: unknown): string | null {
  return MODELOS.find((m) => m.valor === modelo)?.rotulo ?? null;
}

/** "sim" / true / "não" → booleano; vazio → null. */
export function simNaoDaResposta(v: unknown): boolean | null {
  if (typeof v === "boolean") return v;
  const s = String(v ?? "").trim().toLowerCase();
  if (!s) return null;
  if (["sim", "s", "true", "yes", "pode"].includes(s)) return true;
  if (["não", "nao", "n", "false", "no"].includes(s)) return false;
  return null;
}

/** Limite por resposta de texto: protege o formulário público de abuso. */
export const MAX_TEXTO_FICHA = 2000;

/** "1.234,56" / "30%" / "R$ 80" → número; vazio → null. */
export function numeroDaResposta(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = String(v ?? "").replace(/[R$%\s]/g, "");
  if (!s) return null;
  const normal = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s;
  const n = Number(normal);
  return Number.isFinite(n) ? n : null;
}

/** CPL máximo = ticket mediano × margem × conversão (as notas de Fórmulas). */
export function cplMaximo(f: Record<string, unknown>): number | null {
  const t = numeroDaResposta(f.ticket_mediano);
  const m = margemBruta(f);
  const c = numeroDaResposta(f.conversao_percentual);
  if (t === null || m === null || c === null) return null;
  return Math.round(t * (m / 100) * (c / 100) * 100) / 100;
}

/** As partes do custo de cada venda: a margem bruta sai delas quando alguma está preenchida. */
export const CHAVES_CUSTO_VENDA = [
  "custo_produto_percentual", "custo_embalagem_percentual", "impostos_percentual",
  "taxas_venda_percentual", "custo_entrega_percentual", "comissao_percentual",
];

/** Margem bruta = 100 − soma das partes preenchidas. Mesma conta do gatilho `ficha_calcula_margem`. */
export function margemPelosCustos(f: Record<string, unknown>): number | null {
  const partes = CHAVES_CUSTO_VENDA.map((k) => numeroDaResposta(f[k])).filter((n): n is number => n !== null);
  if (!partes.length) return null;
  return Math.round((100 - partes.reduce((a, b) => a + b, 0)) * 100) / 100;
}

/** A margem que vale: a das partes; sem partes, a resposta direta. */
export function margemBruta(f: Record<string, unknown>): number | null {
  return margemPelosCustos(f) ?? numeroDaResposta(f.margem_percentual);
}

/**
 * Margem depois do custo fixo = margem bruta − custo fixo ÷ faturamento. É o que sobra de cada venda para
 * pagar o marketing com o mês inteiro pago. Mesma conta da coluna gerada `margem_apos_fixo`.
 */
export function margemAposFixo(f: Record<string, unknown>): number | null {
  const m = margemBruta(f);
  const fixo = numeroDaResposta(f.custo_fixo_mensal);
  const fat = numeroDaResposta(f.faturamento_mensal);
  if (m === null || fixo === null || fat === null || fat <= 0) return null;
  return Math.round((m - (fixo / fat) * 100) * 100) / 100;
}

/** LTV = ticket mediano × quantas vezes um cliente compra. Mesma conta da coluna gerada `ltv`. */
export function ltv(f: Record<string, unknown>): number | null {
  const t = numeroDaResposta(f.ticket_mediano);
  const n = numeroDaResposta(f.compras_por_cliente);
  if (t === null || n === null) return null;
  return Math.round(t * n * 100) / 100;
}

/** Quanto tempo, em meses, um assinante fica em média: 100 ÷ cancelamento mensal (%). */
export function permanenciaMeses(f: Record<string, unknown>): number | null {
  const churn = numeroDaResposta(f.churn_mensal_percentual);
  if (churn === null || churn <= 0) return null;
  return Math.round((100 / churn) * 10) / 10;
}

/** Quanto cada assinante deixa por mês para pagar o que custou trazê-lo: mensalidade × margem bruta. */
function sobraPorMes(f: Record<string, unknown>): number | null {
  const t = numeroDaResposta(f.ticket_mediano);
  const m = margemBruta(f);
  if (t === null || m === null || t <= 0 || m <= 0) return null;
  return t * (m / 100);
}

/**
 * Custo máximo de anúncio por cliente novo para ele se pagar dentro da meta de payback:
 * mensalidade × margem × meses − custo de ativação. Negativo = nem sem anúncio o cliente se paga na meta.
 */
export function custoMaximoPorAssinante(f: Record<string, unknown>): number | null {
  const sobra = sobraPorMes(f);
  const meses = numeroDaResposta(f.payback_meta_meses);
  if (sobra === null || meses === null || meses <= 0) return null;
  return Math.round((sobra * meses - (numeroDaResposta(f.custo_ativacao) ?? 0)) * 100) / 100;
}

/** Em quantos meses um cliente novo se paga: (custo de anúncio por cliente + ativação) ÷ (mensalidade × margem). */
export function paybackMeses(f: Record<string, unknown>, custoAnuncioPorCliente = 0): number | null {
  const sobra = sobraPorMes(f);
  if (sobra === null) return null;
  return Math.round(((custoAnuncioPorCliente + (numeroDaResposta(f.custo_ativacao) ?? 0)) / sobra) * 10) / 10;
}

/** Quantos campos do modelo do cliente estão respondidos. */
export function completude(
  ficha: Record<string, unknown> | null | undefined, nicho?: NichoFicha | null,
): { respondidos: number; total: number } {
  const campos = [...CAMPOS_FICHA.filter((c) => campoVisivel(c, ficha?.modelo_negocio)), ...camposDoNicho(nicho)];
  const total = campos.length;
  if (!ficha) return { respondidos: 0, total };
  const f = achatarFicha(ficha);
  const respondidos = campos.filter((c) => {
    const v = f[c.chave];
    return v !== null && v !== undefined && String(v).trim() !== "";
  }).length;
  return { respondidos, total };
}

/**
 * Limpa um conjunto de respostas: só as chaves da ficha, texto aparado e com
 * limite, números e sim/não convertidos, modelo só se for um dos conhecidos.
 * Usado pela tela e pelo formulário público.
 */
export function limparRespostas(entrada: Record<string, unknown>): Record<string, string | number | boolean | null> {
  const saida: Record<string, string | number | boolean | null> = {};
  for (const chave of CHAVES_FICHA) {
    if (!(chave in entrada)) continue;
    const v = entrada[chave];
    if (chave === "modelo_negocio") {
      saida[chave] = MODELOS.some((m) => m.valor === v) ? (v as string) : null;
    } else if (CHAVES_SIMNAO.has(chave)) {
      saida[chave] = simNaoDaResposta(v);
    } else if (CHAVES_NUMERICAS.has(chave)) {
      saida[chave] = numeroDaResposta(v);
    } else {
      const s = String(v ?? "").trim().slice(0, MAX_TEXTO_FICHA);
      saida[chave] = s || null;
    }
  }
  return saida;
}

/**
 * As respostas do bloco do nicho, limpas e sem o prefixo, prontas para `respostas_nicho`. Só as perguntas que o
 * nicho tem; vazio vira ausência. `atuais` preserva o que não veio na entrada (pergunta que saiu do nicho continua
 * guardada).
 */
export function limparRespostasNicho(
  entrada: Record<string, unknown>, nicho: NichoFicha | null | undefined, atuais?: unknown,
): Record<string, string | number | boolean> {
  const saida: Record<string, string | number | boolean> = {};
  if (atuais && typeof atuais === "object" && !Array.isArray(atuais)) Object.assign(saida, atuais);
  for (const c of camposDoNicho(nicho)) {
    if (!(c.chave in entrada)) continue;
    const k = c.chave.slice(PREFIXO_NICHO.length);
    const v = entrada[c.chave];
    let limpo: string | number | boolean | null;
    if (c.tipo === "simnao") limpo = simNaoDaResposta(v);
    else if (c.tipo === "reais" || c.tipo === "percentual" || c.tipo === "numero") limpo = numeroDaResposta(v);
    else limpo = String(v ?? "").trim().slice(0, MAX_TEXTO_FICHA) || null;
    if (limpo === null) delete saida[k];
    else saida[k] = limpo;
  }
  return saida;
}

/** Resposta preenchida? `false` (respondeu "não") conta como respondida; vazio não. */
const respondida = (v: unknown) => v !== null && v !== undefined && String(v).trim() !== "";

/**
 * As perguntas da ficha em texto, prontas para colar no WhatsApp do cliente.
 * Quem responde é o dono; a agência passa as respostas para o modal.
 *
 * Só vai o que ainda está em branco (21/11/2026): mandar de novo o que o dono já
 * respondeu cansa e faz parecer que ninguém leu. Bloco sem pergunta pendente some.
 * `null` = não há nada a perguntar.
 */
export function perguntasParaWhatsApp(
  empresa: string, fichaBanco: Record<string, unknown> | null | undefined, responsavel?: string, nicho?: NichoFicha | null,
): string | null {
  const ficha = achatarFicha(fichaBanco);
  const modelo = ficha?.modelo_negocio;
  const nome = responsavel?.split(" ")[0];
  let n = 0;
  let jaRespondidas = 0;
  const blocos = blocosDoModelo(modelo, nicho)
    .map((b) => {
      const pendentes = b.campos.filter((c) => {
        if (respondida(ficha?.[c.chave])) { jaRespondidas++; return false; }
        return true;
      });
      if (!pendentes.length) return null;
      return [
        `*${b.titulo}*`,
        ...pendentes.map((c) => c.tipo === "escolha"
          ? [`${++n}. ${c.pergunta}`, ...(c.opcoes ?? []).map((o) => `   • ${o.rotulo}`)].join("\n")
          : `${++n}. ${c.pergunta}`),
      ].join("\n");
    })
    .filter((b): b is string => b !== null);
  if (!blocos.length) return null;
  const fim = modelo ? [] : ["Depois que você me disser qual é o seu modelo de negócio, te mando mais algumas perguntas específicas."];
  const abertura = jaRespondidas > 0
    ? `Oi${nome ? `, ${nome}` : ""}! Obrigado pelas respostas que você já mandou sobre a ${empresa}. Para fechar a análise, `
      + "faltam só estas. Pode ser por texto ou áudio, e o que não souber pode pular."
    : `Oi${nome ? `, ${nome}` : ""}! Para a gente acertar ainda mais nos anúncios da ${empresa}, preciso que você responda `
      + "estas perguntas sobre o seu negócio. Só você sabe responder. Pode ser por texto ou áudio, e o que não souber pode pular.";
  return [abertura, ...blocos, ...fim].join("\n\n");
}
