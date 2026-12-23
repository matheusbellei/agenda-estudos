-- Compensado e "O que aconteceu?" (dez/2026). Rode no SQL Editor do Supabase antes de publicar.
-- Pode rodar mais de uma vez sem problema.

-- 1) Novo estado do bloco: compensado (amarelo).
do $$
declare r record;
begin
  for r in select conname from pg_constraint
           where conrelid = 'public.blocks'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%status%'
  loop
    execute format('alter table public.blocks drop constraint %I', r.conname);
  end loop;
end $$;
alter table public.blocks add constraint blocks_status_check
  check (status in ('planned','done','missed','compensated'));

-- 2) Não feito com um campo só: o "por que não fez" entra no começo do "o que fez no lugar".
update public.blocks
   set instead_note = case
         when btrim(instead_note) = '' or btrim(instead_note) = btrim(motivo) then btrim(motivo)
         else btrim(motivo) || E'\n' || btrim(instead_note)
       end,
       motivo = ''
 where btrim(motivo) <> '';
