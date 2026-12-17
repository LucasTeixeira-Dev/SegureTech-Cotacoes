-- Um serviço do dados.json traz descrição ("Danos da natureza": enchente, raios e queda de árvore).
alter table public.servicos add column if not exists descricao text;
notify pgrst, 'reload schema';
