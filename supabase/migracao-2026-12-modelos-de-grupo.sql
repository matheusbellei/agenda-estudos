-- Modelos de grupo de flashcards (dez/2026): o esqueleto de um grupo — os subgrupos e baralhos escolhidos, com os
-- ajustes e, se a pessoa quiser, os flashcards (só o conteúdo, sem progresso) — para criar grupos novos a partir dele.
-- Rode no SQL Editor do Supabase. Pode rodar mais de uma vez sem problema.
create table if not exists public.modelos_flash (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome           text not null check (length(trim(nome)) between 1 and 60),
  estrutura      jsonb not null default '{"filhos": []}'::jsonb check (jsonb_typeof(estrutura) = 'object'),
  com_flashcards boolean not null default false,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now()
);
create unique index if not exists modelos_flash_nome_unico on public.modelos_flash (owner_id, lower(trim(nome)));

alter table public.modelos_flash enable row level security;
revoke all on public.modelos_flash from anon, authenticated;
grant select, insert, update, delete on public.modelos_flash to authenticated;
grant select, insert, update, delete on public.modelos_flash to service_role;
drop policy if exists "ver o meu" on public.modelos_flash;
drop policy if exists "criar o meu" on public.modelos_flash;
drop policy if exists "alterar o meu" on public.modelos_flash;
drop policy if exists "apagar o meu" on public.modelos_flash;
create policy "ver o meu" on public.modelos_flash for select to authenticated using (owner_id = (select auth.uid()));
create policy "criar o meu" on public.modelos_flash for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "alterar o meu" on public.modelos_flash for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "apagar o meu" on public.modelos_flash for delete to authenticated using (owner_id = (select auth.uid()));
