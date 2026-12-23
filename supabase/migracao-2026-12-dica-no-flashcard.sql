-- Dica do flashcard (dez/2026): um texto opcional que não aparece na lista nem na pergunta; no estudo, abre ao tocar
-- em "Dica". Rode no SQL Editor do Supabase. Pode rodar mais de uma vez sem problema.
alter table public.flashcards add column if not exists dica text not null default '';
