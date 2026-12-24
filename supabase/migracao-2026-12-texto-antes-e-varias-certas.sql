-- Flashcards: texto antes das respostas e mais de uma alternativa certa (24/12/2026).
-- Rode no SQL Editor do Supabase antes de publicar. Pode rodar mais de uma vez sem problema.
-- Só acrescenta: nenhum flashcard nem regra existente muda (o acesso por dono da tabela já vale para os campos novos).

-- "Digitar a resposta": o que já aparece escrito antes de cada resposta, na mesma ordem delas (a do verso, depois as de `alternativas`).
alter table public.flashcards add column if not exists antes text[] not null default '{}';

-- "Escolher alternativa": as outras certas, além da que fica no verso.
alter table public.flashcards add column if not exists certas text[] not null default '{}';
