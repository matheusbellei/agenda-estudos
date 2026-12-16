-- Flashcards de um card dentro de um grupo de baralhos (dez/2026). Rode no SQL Editor do Supabase.
-- Pode rodar mais de uma vez sem problema.
-- Sem chave estrangeira de propósito: o backup grava os cards antes dos baralhos; grupo apagado ou alheio o app trata como "sem grupo".
alter table public.cards add column if not exists flash_grupo_id uuid;
