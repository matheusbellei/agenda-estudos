-- Fim da repetição de blocos (dez/2026): o app não tem mais "Repetir toda semana"; para repetir, aplica-se um modelo.
-- Conversão única: cada dia de cada bloco que repete vira um bloco normal (com título, horário, tag, card, flashcards
-- e lembrete), do começo da regra até domingo, 20/12/2026. Os dias já gravados (marcados, editados ou excluídos só
-- naquele dia) ficam como estão, sem apontar para a regra. Depois as regras saem — sem blocos ligados, nada vai junto.
-- A tabela commitments continua existindo, vazia (a função "lembretes" ainda a lê).
-- Antes de rodar: baixe um backup em Configurações. Rode no SQL Editor do Supabase. Pode rodar mais de uma vez.
begin;

-- 1. Os dias que ainda não estão gravados viram blocos (o dia gravado, mesmo excluído, já vale por si).
--    O id do bloco é o da regra com a data no lugar de 8 dígitos: é o mesmo que o app dá ao restaurar um backup
--    antigo, então restaurar um backup de antes desta migração não duplica os dias. E, se um app rodar o script
--    em partes e parar no meio, rodar de novo pula os dias já criados.
insert into public.blocks (id, owner_id, date, start_min, end_min, kind, title, category_id, card_id, baralho_id, lembrete_min, status, instead_note)
select (substr(c.id::text, 1, 24) || to_char(d.dia, 'YYYYMMDD') || substr(c.id::text, 33, 4))::uuid, c.owner_id, d.dia, c.start_min, c.end_min, case when c.card_id is null then 'commitment' else 'study' end,
       c.title, c.category_id, c.card_id, c.baralho_id, c.lembrete_min, 'planned', ''
from public.commitments c
cross join lateral (
  select g::date as dia
  from generate_series(c.valid_from::timestamp, least(coalesce(c.valid_to, date '2026-12-20'), date '2026-12-20')::timestamp, interval '1 day') g
) d
where extract(isodow from d.dia)::int = any (c.days)
  and not exists (select 1 from public.blocks b where b.commitment_id = c.id and b.date = d.dia)
on conflict (id) do nothing;

-- 2. Os dias gravados deixam de apontar para a regra.
update public.blocks set commitment_id = null where commitment_id is not null;

-- 3. As regras saem.
delete from public.commitments;

commit;
