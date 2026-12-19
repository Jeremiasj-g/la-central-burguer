-- QA sólo DEV. Vectores artificiales de prueba, descartados mediante rollback.
begin;
do $$
begin
  if (select count(*) from public.assistant_knowledge_fragments) <> 14 then raise exception 'Corpus incompleto'; end if;
  if exists(select 1 from pg_class where relname in ('assistant_knowledge_documents','assistant_knowledge_fragments','assistant_knowledge_embeddings') and not relrowsecurity) then raise exception 'RLS ausente'; end if;
  if has_table_privilege('authenticated','public.assistant_knowledge_fragments','SELECT')
      or has_table_privilege('anon','public.assistant_knowledge_embeddings','SELECT')
      or has_function_privilege('authenticated','public.assistant_knowledge_search_text(text)','EXECUTE')
      or has_function_privilege('anon','public.assistant_knowledge_search_vector(extensions.vector,double precision)','EXECUTE')
      or has_table_privilege('service_role','public.assistant_knowledge_fragments','UPDATE') then raise exception 'Permisos excesivos'; end if;
end $$;
-- Vectores artificiales sólo dentro de la transacción; rollback restaura los existentes.
insert into public.assistant_knowledge_embeddings(document_id,version,model,embedding)
values ('demo-catalogo-01',1,'gemini-embedding-001',(array[1::real]||array_fill(0::real,array[767]))::extensions.vector),
('demo-recetas-01',1,'gemini-embedding-001',(array[0::real,1::real]||array_fill(0::real,array[766]))::extensions.vector)
on conflict(document_id,version,model) do update set embedding=excluded.embedding;
set local role service_role;
do $$
declare found_id text; found_count integer;
begin
  if public.assistant_knowledge_search_text('promoción Cometa')->'matches'->0->>'id'<>'demo-promociones-01' then raise exception 'FTS incorrecta'; end if;
  if public.assistant_knowledge_search_text('clima Marte')->'matches'<>'[]'::jsonb then raise exception 'FTS irrelevante'; end if;
  if public.assistant_knowledge_search_text('Prisma')->'matches'->0->>'id' is distinct from 'demo-recetas-02' then raise exception 'FTS ampliada incorrecta'; end if;
  select id into found_id from public.assistant_knowledge_search_vector((array[1::real]||array_fill(0::real,array[767]))::extensions.vector,0.99) limit 1;
  if found_id is distinct from 'demo-catalogo-01' then raise exception 'Ranking vectorial incorrecto'; end if;
  select count(*) into found_count from public.assistant_knowledge_search_vector((array[0::real,0::real,1::real]||array_fill(0::real,array[765]))::extensions.vector,1);
  if found_count<>0 then raise exception 'Umbral no respetado'; end if;
end $$;
reset role;
rollback;
select 'assistant_knowledge_hybrid: OK' as result;
