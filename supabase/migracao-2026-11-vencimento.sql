-- Data de vencimento do card (estilo Trello). Rode no SQL Editor do Supabase antes de publicar.
alter table public.cards add column if not exists due_date date;
