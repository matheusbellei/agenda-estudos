-- "Estudei no lugar?" (dez/2026). Rode no SQL Editor do Supabase antes de publicar.
-- Pode rodar mais de uma vez sem problema.

-- O estudo feito no lugar de um bloco não feito aponta para ele. Se o bloco não feito for apagado, o estudo fica como bloco comum.
alter table public.blocks add column if not exists no_lugar_de uuid references public.blocks(id) on delete set null;
