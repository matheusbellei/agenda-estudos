-- Melhorias da revisão de 23/12/2026. Pode rodar mais de uma vez sem problema.
-- Rode antes de publicar a função "lembretes" nova: ela depende do índice único dos adiamentos.

-- "Adiar 10 min": um por bloco e dia. Usar o mesmo link de novo só muda o horário.
delete from public.adiamentos a using public.adiamentos b
  where a.owner_id = b.owner_id and a.ref = b.ref and a.data = b.data and (a.quando, a.id) < (b.quando, b.id);
create unique index if not exists adiamentos_um_por_bloco on public.adiamentos (owner_id, ref, data);

-- "No lugar de" e revisão só podem apontar para o que é da própria conta, como os outros vínculos do bloco.
-- A regra de blocks não pode consultar blocks (o Postgres acusa recursão): a função confere por fora das regras.
-- "volatile" para enxergar o bloco gravado no mesmo envio (a restauração do backup grava em lote).
create or replace function public.e_meu_bloco(bloco uuid) returns boolean
  language sql volatile security definer set search_path = ''
  as $$ select exists (select 1 from public.blocks b where b.id = bloco and b.owner_id = (select auth.uid())) $$;
revoke all on function public.e_meu_bloco(uuid) from public, anon;
grant execute on function public.e_meu_bloco(uuid) to authenticated;
drop policy if exists "bloco aponta para o que é meu" on public.blocks;
create policy "bloco aponta para o que é meu" on public.blocks as restrictive for all to authenticated
  using (true)
  with check ((no_lugar_de is null or public.e_meu_bloco(no_lugar_de))
    and (revisao_id is null or exists (select 1 from public.revisoes r where r.id = revisao_id and r.owner_id = (select auth.uid()))));

-- Anexos: até 20 MB por arquivo.
do $$ begin
  if to_regclass('storage.buckets') is not null then
    update storage.buckets set file_size_limit = 20971520 where id = 'anexos';
  end if;
end $$;

-- Histórico do agendador: apaga todo dia, às 03:17 de Brasília, o que tem mais de 7 dias (sem isto ele só cresce).
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('limpar-historico-do-agendador', '17 6 * * *',
      'delete from cron.job_run_details where start_time < now() - interval ''7 days''');
  end if;
end $$;
