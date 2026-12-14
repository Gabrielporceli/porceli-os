-- ─────────────────────────────────────────────────────────────────────────
-- Ficha por nicho (14/12/2026).
--
-- A ficha comum (modelo de negócio, custos, números, oferta, público, marca)
-- vale para todo cliente. O que é próprio de um mercado (cardápio e apps de
-- delivery no restaurante; portais e carteira na imobiliária) fica no NICHO:
-- o Gabriel escolhe o nicho no cadastro do cliente e a ficha ganha o bloco
-- daquele nicho. Nicho novo = o primeiro cliente dele constrói o bloco; do
-- segundo em diante a base já existe.
--
-- O nicho é mais que perguntas: é o "kit" do mercado. `analise` diz o que a
-- análise de mercado busca e mostra naquele nicho, e `conteudo_url` aponta o
-- guia de posicionamento e conteúdo pronto (restaurante = P-MAX).
--
-- As perguntas ficam no banco (não no código) para um nicho novo não precisar
-- de publicação do sistema. As respostas do bloco ficam em
-- client_fichas.respostas_nicho (jsonb), pelas chaves das perguntas.
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.nichos (
  slug          text primary key check (slug ~ '^[a-z0-9-]+$'),
  nome          text not null,
  descricao     text,
  perguntas     jsonb not null default '[]'::jsonb check (jsonb_typeof(perguntas) = 'array'),
  analise       text,
  conteudo_url  text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

drop trigger if exists nichos_updated_at on public.nichos;
create trigger nichos_updated_at before update on public.nichos
  for each row execute function update_updated_at_column();

alter table public.nichos enable row level security;
-- Biblioteca da agência: quem entra no sistema lê. Quem cria e muda nicho é a
-- agência pelo banco ou pelo agente (service role), com o ok do Gabriel.
drop policy if exists "nichos leitura" on public.nichos;
create policy "nichos leitura" on public.nichos for select to authenticated using (true);

alter table public.clients
  add column if not exists nicho text references public.nichos(slug) on update cascade on delete set null;

alter table public.client_fichas
  add column if not exists respostas_nicho jsonb not null default '{}'::jsonb
    check (jsonb_typeof(respostas_nicho) = 'object'),
  -- Mercado e posicionamento: base da análise de mercado e do guia de conteúdo, para todo cliente.
  add column if not exists regioes_atendidas        text,
  add column if not exists sazonalidade             text,
  add column if not exists historia                 text,
  add column if not exists quem_aparece             text,
  add column if not exists frequencia_gravacao      text,
  add column if not exists perfis_referencia        text,
  add column if not exists objecoes                 text,
  add column if not exists reclamacoes_concorrentes text,
  add column if not exists provas                   text,
  add column if not exists identidade_visual        text,
  -- Assinatura / mensalidade: base de clientes, cancelamento e payback.
  add column if not exists clientes_ativos          numeric(12,0) check (clientes_ativos is null or clientes_ativos >= 0),
  add column if not exists churn_mensal_percentual  numeric(5,2) check (churn_mensal_percentual is null or churn_mensal_percentual between 0 and 100),
  add column if not exists custo_ativacao           numeric(12,2) check (custo_ativacao is null or custo_ativacao >= 0),
  add column if not exists payback_meta_meses       numeric(5,1) check (payback_meta_meses is null or payback_meta_meses > 0);

-- Modelo novo: assinatura / mensalidade (provedor, academia, escola, software).
alter table public.client_fichas drop constraint if exists client_fichas_modelo_negocio_check;
alter table public.client_fichas add constraint client_fichas_modelo_negocio_check
  check (modelo_negocio is null or modelo_negocio in ('local', 'servico', 'ecommerce', 'infoproduto', 'alto_valor', 'b2b', 'recorrente'));

-- ── Os nichos que a agência já atende ─────────────────────────────────────
insert into public.nichos (slug, nome, descricao, analise, conteudo_url, perguntas) values
('restaurante', 'Restaurante e delivery',
 'Pizzaria, hamburgueria, restaurante, japonês, açaí, marmitaria: delivery, retirada e salão.',
 'Análise padrão da skill analise-mercado (modelo Lapace): concorrentes no Google Maps com nota e avaliações, mapa de raios de entrega e zonas mar azul/amarelo/vermelho, preços dos cardápios online (cliente e 2–3 concorrentes), apps de delivery, Instagram e anúncios ativos dos concorrentes, população e renda por bairro (IBGE), plano de Meta Ads em fases.',
 'https://conteudo-pmax.vercel.app',
 $j$[
  {"chave":"cardapio_link","rotulo":"Cardápio online","tipo":"texto","pergunta":"Qual é o link do seu cardápio online?","exemplo":"pedido.anota.ai/seunegocio"},
  {"chave":"sistema_pedidos","rotulo":"Sistema de pedidos","tipo":"texto","pergunta":"Por qual sistema chegam os pedidos?","exemplo":"Anota AI, Brendi, Saipos, iFood, só WhatsApp…"},
  {"chave":"mix_atendimento","rotulo":"Delivery, retirada e salão","tipo":"texto","pergunta":"De cada 100 pedidos, quantos são delivery, quantos retirada e quantos no salão?","exemplo":"60 delivery, 10 retirada, 30 salão"},
  {"chave":"pedidos_apps_percentual","rotulo":"Pedidos pelos apps","tipo":"percentual","pergunta":"De cada 100 pedidos, quantos chegam pelo iFood ou outro app?","exemplo":"Ex.: 40"},
  {"chave":"pedidos_por_dia","rotulo":"Pedidos por dia","tipo":"texto","pergunta":"Quantos pedidos vocês fazem num dia normal? E no melhor dia da semana?","exemplo":"40 na terça, 120 no sábado"},
  {"chave":"dias_pico","rotulo":"Dias e horários fortes e fracos","tipo":"longo","pergunta":"Quais dias e horários vendem mais? E quais são os mais fracos?"},
  {"chave":"taxa_entrega","rotulo":"Taxa e tempo de entrega","tipo":"texto","pergunta":"Quanto cobra de taxa de entrega e em quanto tempo o pedido chega?","exemplo":"R$ 6 até 5 km, 40 minutos"},
  {"chave":"mais_vendido","rotulo":"Mais vendido e mais lucrativo","tipo":"longo","pergunta":"Qual produto mais vende? E qual dá mais lucro?"},
  {"chave":"base_clientes","rotulo":"Lista de clientes","tipo":"texto","pergunta":"Quantos clientes você tem na lista do WhatsApp ou no sistema de pedidos?","exemplo":"Ex.: 2.300 contatos"},
  {"chave":"cupom","rotulo":"Cupom e desconto","tipo":"longo","pergunta":"Usa cupom ou promoção? Até quanto de desconto dá para dar sem perder dinheiro?"},
  {"chave":"fotos_pratos","rotulo":"Fotos e vídeos dos produtos","tipo":"texto","pergunta":"Tem fotos ou vídeos bons dos produtos? Quem faz?"}
 ]$j$::jsonb),
('imobiliaria', 'Imobiliária e corretor',
 'Imobiliária, corretor autônomo, lançamentos: venda e locação de imóveis.',
 'Concorrentes (imobiliárias e corretores da região) no Google Maps com nota e avaliações, Instagram e anúncios ativos deles, presença e volume de anúncios nos portais (ZAP, Viva Real, OLX, Chaves na Mão), faixa de preço do metro quadrado por bairro atendido, lançamentos e construtoras da região, população e renda por bairro (IBGE), plano de Meta e Google por faixa de preço (cada faixa é um público).',
 null,
 $j$[
  {"chave":"tipo_operacao","rotulo":"Venda, locação ou lançamentos","tipo":"texto","pergunta":"Vocês trabalham com venda, locação, lançamentos ou tudo? O que dá mais dinheiro?"},
  {"chave":"bairros","rotulo":"Bairros e regiões","tipo":"longo","pergunta":"Quais bairros e regiões vocês atendem? Onde estão os imóveis que mais vendem?"},
  {"chave":"faixa_preco_imoveis","rotulo":"Faixa de preço","tipo":"texto","pergunta":"Qual a faixa de preço dos imóveis que vocês mais vendem?","exemplo":"De R$ 400 mil a R$ 900 mil"},
  {"chave":"carteira","rotulo":"Carteira de imóveis","tipo":"texto","pergunta":"Quantos imóveis vocês têm na carteira hoje? Quantos são exclusivos?","exemplo":"120, 15 exclusivos"},
  {"chave":"corretores","rotulo":"Corretores","tipo":"texto","pergunta":"Quantos corretores atendem os contatos que chegam? Quem faz o primeiro atendimento?"},
  {"chave":"comissao_imobiliaria","rotulo":"Comissão","tipo":"texto","pergunta":"Qual é a comissão sobre a venda (e sobre a locação)? Quanto fica com o corretor?","exemplo":"6% na venda, metade do corretor"},
  {"chave":"crm","rotulo":"Sistema dos contatos","tipo":"texto","pergunta":"Onde vocês registram os contatos e as visitas?","exemplo":"Jetimob, Imobzi, Kenlo, planilha, só WhatsApp"},
  {"chave":"portais","rotulo":"Portais","tipo":"longo","pergunta":"Anunciam em portais (ZAP, Viva Real, OLX, Chaves na Mão)? Quanto gastam por mês e quantos contatos vêm de lá?"},
  {"chave":"origem_vendas","rotulo":"De onde vieram as últimas vendas","tipo":"longo","pergunta":"Nas últimas vendas, de onde veio o cliente? (indicação, portal, Instagram, placa, anúncio)"},
  {"chave":"perfil_comprador","rotulo":"Quem compra","tipo":"longo","pergunta":"Quem mais compra: quem vai morar ou quem investe? Primeiro imóvel, troca por um maior, alto padrão?"},
  {"chave":"financiamento","rotulo":"Financiamento","tipo":"texto","pergunta":"De cada 10 compradores, quantos financiam? Vocês têm correspondente bancário?"},
  {"chave":"captacao","rotulo":"Captação de imóveis","tipo":"longo","pergunta":"Como vocês conseguem imóveis novos para vender? Querem anúncio para atrair proprietários também?"},
  {"chave":"lancamentos","rotulo":"Construtoras e lançamentos","tipo":"texto","pergunta":"Trabalham com construtoras ou lançamentos? Quais?"}
 ]$j$::jsonb)
on conflict (slug) do nothing;

-- Clientes que já são desses nichos.
update public.clients set nicho = 'restaurante'
 where nicho is null and company in ('Lapace', 'Julios Burguer', 'Oka Restô', 'Bravus Hamburgueria');
update public.clients set nicho = 'imobiliaria'
 where nicho is null and company in ('Mayke Arruda', 'NOVA HOUSE NEGOCIOS IMOBILIÁRIOS', 'Somos Dois Negócios Imobiliários', 'El Hage Imoveis');
