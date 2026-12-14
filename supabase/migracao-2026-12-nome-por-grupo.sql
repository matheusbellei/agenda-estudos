-- Baralhos e grupos com o mesmo nome em grupos diferentes (dez/2026). Rode no SQL Editor do Supabase.
-- Pode rodar mais de uma vez sem problema.
drop index if exists public.baralhos_nome_unico;
create unique index if not exists baralhos_nome_no_grupo on public.baralhos
  (owner_id, coalesce(pai_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(trim(nome)));
