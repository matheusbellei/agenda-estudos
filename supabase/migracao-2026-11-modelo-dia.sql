-- Modelo de dia: os modelos ganham um tipo ('semana' ou 'dia'). Modelos antigos viram 'semana'.
-- Pode rodar de novo sem problema.
alter table public.modelos add column if not exists tipo text not null default 'semana';
alter table public.modelos drop constraint if exists modelos_tipo_check;
alter table public.modelos add constraint modelos_tipo_check check (tipo in ('semana', 'dia'));
