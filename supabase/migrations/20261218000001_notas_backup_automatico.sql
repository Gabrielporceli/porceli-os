-- Cópia automática das notas para o GitHub (18/12/2026).
-- A função notes-sync-auto roda pelo cron a cada 2 min, só quando há nota
-- pendente parada há mais de 2 min. Ver docs/NOTAS.md, seção 1.
create or replace function public.notas_chave_cron_ok(k text) returns boolean
language sql security definer set search_path = public, vault as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'cron_function_key' and decrypted_secret = k and coalesce(k,'') <> '')
$$;
revoke all on function public.notas_chave_cron_ok(text) from public, anon, authenticated;
grant execute on function public.notas_chave_cron_ok(text) to service_role;

create or replace function public.notas_pendentes_backup(lim int default 15) returns table(id uuid)
language sql security definer set search_path = public as $$
  select n.id from notes n
  where (n.synced_at is null or n.updated_at > n.synced_at)
    and n.updated_at < now() - interval '2 minutes'
  order by n.updated_at
  limit lim
$$;
revoke all on function public.notas_pendentes_backup(int) from public, anon, authenticated;
grant execute on function public.notas_pendentes_backup(int) to service_role;

select cron.schedule('notas-backup-github', '*/2 * * * *', $c$SELECT public.cron_call('notas-backup-github', 'notes-sync-auto', '{}'::jsonb, 0)
    WHERE EXISTS (SELECT 1 FROM public.notes WHERE (synced_at IS NULL OR updated_at > synced_at) AND updated_at < now() - interval '2 minutes')$c$);
