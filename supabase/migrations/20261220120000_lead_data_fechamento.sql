-- ─────────────────────────────────────────────────────────────────────────
-- Data de fechamento no lead (20/12/2026).
--
-- Enquanto o lead está em aberto é a previsão, preenchida à mão. Quando ele
-- entra na etapa CLIENTE vira a data de hoje (o dia em que fechou). Alimenta
-- "Fecha este mês" e "Ganho no mês" no topo do Funil. Fica no banco porque os
-- agentes também movem leads, sem passar pela tela.
-- ─────────────────────────────────────────────────────────────────────────
alter table public.leads
  add column if not exists data_fechamento date;

create or replace function public.lead_marcar_fechamento()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.stage is distinct from old.stage
     and exists (select 1 from public.stages s where s.id::text = new.stage::text and lower(trim(s.name)) = 'cliente')
  then
    new.data_fechamento := (now() at time zone 'America/Cuiaba')::date;
  end if;
  return new;
end;
$$;

drop trigger if exists lead_marcar_fechamento on public.leads;
create trigger lead_marcar_fechamento
  before update of stage on public.leads
  for each row execute function public.lead_marcar_fechamento();
