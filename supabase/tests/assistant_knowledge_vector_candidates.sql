-- QA sin alterar embeddings reales; usa un vector del corpus únicamente dentro de PostgreSQL.
begin;
do $$
begin
  if has_function_privilege('anon','public.assistant_knowledge_vector_candidates(extensions.vector)','EXECUTE')
    or has_function_privilege('authenticated','public.assistant_knowledge_vector_candidates(extensions.vector)','EXECUTE')
    or not has_function_privilege('service_role','public.assistant_knowledge_vector_candidates(extensions.vector)','EXECUTE') then
    raise exception 'Privilegios incorrectos';
  end if;
end $$;
set local role service_role;
do $$
declare query_vector extensions.vector; top_id text; top_score double precision; n integer; difference integer;
begin
  select embedding into query_vector from public.assistant_knowledge_embeddings where document_id='demo-promociones-01' and version=1 and model='gemini-embedding-001';
  if query_vector is null then raise exception 'Indexar corpus sintético antes de esta prueba'; end if;
  select id,score into top_id,top_score from public.assistant_knowledge_vector_candidates(query_vector) limit 1;
  select count(*) into n from public.assistant_knowledge_vector_candidates(query_vector);
  if top_id is distinct from 'demo-promociones-01' or abs(top_score-1)>0.00001 or n<>6 then raise exception 'Ranking incompleto o incorrecto'; end if;
  select count(*) into difference from (
    (select * from public.assistant_knowledge_vector_candidates(query_vector) where score>=0.65
     except select * from public.assistant_knowledge_search_vector(query_vector,0.65))
    union all
    (select * from public.assistant_knowledge_search_vector(query_vector,0.65)
     except select * from public.assistant_knowledge_vector_candidates(query_vector) where score>=0.65)
  ) delta;
  if difference<>0 then raise exception 'Selección original difiere'; end if;
end $$;
reset role;
rollback;
select 'assistant_knowledge_vector_candidates: OK' as result;
