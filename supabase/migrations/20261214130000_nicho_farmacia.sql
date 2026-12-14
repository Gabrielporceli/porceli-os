-- Nicho Farmácia e fármacos online (14/12/2026): venda online de medicamento ou fármaco com receita, como a
-- CP Cann (canabidiol importado pela Anvisa, RDC 660). O modelo de negócio continua "venda online com entrega";
-- o que é próprio desse mercado (receita, Anvisa, médicos prescritores, o que a lei não deixa anunciar) fica aqui.
insert into public.nichos (slug, nome, descricao, analise, conteudo_url, perguntas) values
('farmacia', 'Farmácia e fármacos online',
 'Farmácia online, medicamento e fármaco com receita, cannabis medicinal (importação pela Anvisa).',
 'Concorrentes (marcas, farmácias e associações do mesmo produto) com preço por produto e concentração, volume de busca no Google dos termos de tratamento e do princípio ativo, anúncios ativos deles na Biblioteca da Meta e no Google, avaliações (Google e Reclame Aqui), o que a regra do setor permite anunciar (Anvisa, RDC 660, CFM) e por onde o paciente chega (médico prescritor, busca, indicação). Plano de mídia sem anunciar o produto: tratamento, informação e médico.',
 null,
 $j$[
  {"chave":"produtos","rotulo":"Produtos","tipo":"longo","pergunta":"Quais produtos vocês vendem? Concentrações, tamanhos e preços.","exemplo":"Óleo 3000 mg R$ 890, 6000 mg R$ 1.490…"},
  {"chave":"tratamentos","rotulo":"Para que os pacientes procuram","tipo":"longo","pergunta":"Para quais problemas de saúde os pacientes mais procuram vocês?","exemplo":"Ansiedade, insônia, dor crônica, autismo…"},
  {"chave":"receita","rotulo":"Receita","tipo":"longo","pergunta":"O paciente precisa de receita? Como ele consegue, se ainda não tem?"},
  {"chave":"medicos","rotulo":"Médicos prescritores","tipo":"longo","pergunta":"Vocês trabalham com médicos parceiros? Quantos prescrevem e como o paciente chega até eles?"},
  {"chave":"autorizacao","rotulo":"Autorização e importação","tipo":"longo","pergunta":"Como funciona a autorização (Anvisa) e a importação? Quanto tempo leva do pedido até a entrega?"},
  {"chave":"jornada","rotulo":"Etapas até a compra","tipo":"longo","pergunta":"Do primeiro contato até o produto chegar, quais são as etapas e quem cuida de cada uma?"},
  {"chave":"reposicao","rotulo":"Reposição","tipo":"texto","pergunta":"Quanto tempo dura um frasco ou uma caixa? De quanto em quanto tempo o paciente precisa repor?","exemplo":"Cerca de 60 dias"},
  {"chave":"pagamento","rotulo":"Pagamento","tipo":"texto","pergunta":"Como o paciente paga? Parcela no cartão? Tem desconto no Pix?"},
  {"chave":"acompanhamento","rotulo":"Acompanhamento","tipo":"longo","pergunta":"Vocês acompanham o paciente depois da compra (dose, adaptação, reposição)? Como?"},
  {"chave":"o_que_nao_pode","rotulo":"O que a lei não deixa anunciar","tipo":"longo","pergunta":"O que a lei ou o conselho não deixa vocês anunciarem ou prometerem?","exemplo":"Nome do produto, promessa de cura, preço…"}
 ]$j$::jsonb)
on conflict (slug) do nothing;

update public.clients set nicho = 'farmacia'
 where nicho is null and company = 'CP CANN CONSULTORIA EMPRESARIAL E PARTICIPACOES LTDA';
