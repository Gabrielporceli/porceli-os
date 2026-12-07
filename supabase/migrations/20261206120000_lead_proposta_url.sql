-- ─────────────────────────────────────────────────────────────────────────
-- Link da proposta no lead (06/12/2026).
--
-- O Gabriel manda a proposta como página (Vercel) e quer guardar o link no
-- lead do CRM, para abrir direto do card. Coluna opcional, só texto.
-- ─────────────────────────────────────────────────────────────────────────
alter table public.leads
  add column if not exists proposta_url text;
