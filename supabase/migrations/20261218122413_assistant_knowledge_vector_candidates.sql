-- Sólo DEV: candidatos completos del corpus de ensayo, sin cambiar el umbral de selección.
-- El servidor aplica y explica el filtro de relevancia; la RPC antigua queda intacta.
create function public.assistant_knowledge_vector_candidates(p_embedding extensions.vector(768))
returns table(id text,version integer,score double precision)
language sql stable security invoker set search_path='' as $$
  select e.document_id,e.version,1-(e.embedding operator(extensions.<=>) p_embedding) as score
  from public.assistant_knowledge_embeddings e
  join public.assistant_knowledge_documents d on d.id=e.document_id and d.classification='synthetic'
  where e.model='gemini-embedding-001'
    and e.version=(select max(f.version) from public.assistant_knowledge_fragments f where f.document_id=e.document_id)
    and extensions.vector_dims(p_embedding)=768 and extensions.vector_norm(p_embedding)>0
  order by e.embedding operator(extensions.<=>) p_embedding,e.document_id limit 6;
$$;
revoke all on function public.assistant_knowledge_vector_candidates(extensions.vector) from public,anon,authenticated;
grant execute on function public.assistant_knowledge_vector_candidates(extensions.vector) to service_role;
