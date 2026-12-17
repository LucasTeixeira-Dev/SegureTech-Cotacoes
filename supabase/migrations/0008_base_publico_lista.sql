-- O público da base passa a ser uma lista: interno, externo ou os dois (pelo menos um).
-- Os valores atuais ('interno' / 'externo') viram listas de um item, sem perda.
alter table public.bases
  alter column publico type text[]
  using case when publico is null or publico = '' then array['externo'] else array[publico] end;

update public.bases set publico = array['externo'] where publico is null or cardinality(publico) = 0;

alter table public.bases
  alter column publico set default array['externo'],
  alter column publico set not null,
  add constraint bases_publico_valido
    check (cardinality(publico) > 0 and publico <@ array['interno', 'externo']);
