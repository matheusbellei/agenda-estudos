-- Flashcard "Escolher alternativa" (dez/2026). Rode no SQL Editor do Supabase antes de publicar.
-- Pode rodar mais de uma vez sem problema.

-- As alternativas erradas (a certa continua no verso).
alter table public.flashcards add column if not exists alternativas text[] not null default '{}';

-- Novo tipo de flashcard.
do $$
declare r record;
begin
  for r in select conname from pg_constraint
           where conrelid = 'public.flashcards'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%tipo%'
  loop
    execute format('alter table public.flashcards drop constraint %I', r.conname);
  end loop;
end $$;
alter table public.flashcards add constraint flashcards_tipo_check
  check (tipo in ('basico','invertido','lacuna','digitar','alternativas'));
