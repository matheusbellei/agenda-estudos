-- Pendências do Compensado (24/12/2026). Rode no SQL Editor do Supabase antes de publicar.
-- Pode rodar mais de uma vez sem problema. Só acrescenta: nenhum bloco nem regra existente muda.

-- O bloco compensado aponta para o bloco que o compensou. Se este for apagado, a pendência volta.
alter table public.blocks add column if not exists compensado_em uuid references public.blocks(id) on delete set null;

-- Só pode apontar para um bloco da própria conta, como os outros vínculos.
-- Regra separada da "bloco aponta para o que é meu": rodar de novo a migração que cria aquela não tira esta proteção.
drop policy if exists "bloco compensado por um bloco meu" on public.blocks;
create policy "bloco compensado por um bloco meu" on public.blocks as restrictive for all to authenticated
  using (true)
  with check (compensado_em is null or public.e_meu_bloco(compensado_em));
