-- Corpus sintético exclusivamente. No accede a tablas operativas.
create extension if not exists vector with schema extensions;

create table public.assistant_knowledge_documents (
  id text primary key check (id ~ '^demo-[a-z]+-[0-9]{2}$'),
  module text not null check (module in ('catalogo','recetas','promociones','pedidos','cobros','reportes')),
  classification text not null check (classification='synthetic')
);
create table public.assistant_knowledge_fragments (
  document_id text not null references public.assistant_knowledge_documents(id),
  version integer not null check (version between 1 and 100000),
  title text not null check (char_length(title) between 1 and 160),
  source text not null check (char_length(source) between 1 and 160),
  content text not null check (char_length(content) between 1 and 600),
  search_terms text not null check (char_length(search_terms) between 1 and 2000),
  search_vector tsvector generated always as (
    setweight(to_tsvector('spanish'::regconfig,title || ' ' || search_terms),'A') ||
    setweight(to_tsvector('spanish'::regconfig,content),'C')
  ) stored,
  primary key(document_id,version)
);
create index assistant_knowledge_fts_idx on public.assistant_knowledge_fragments using gin(search_vector);

create table public.assistant_knowledge_embeddings (
  document_id text not null,
  version integer not null,
  model text not null check (model='gemini-embedding-001'),
  embedding extensions.vector(768) not null check (extensions.vector_norm(embedding)>0),
  indexed_at timestamptz not null default now(),
  primary key(document_id,version,model),
  foreign key(document_id,version) references public.assistant_knowledge_fragments(document_id,version)
);

alter table public.assistant_knowledge_documents enable row level security;
alter table public.assistant_knowledge_fragments enable row level security;
alter table public.assistant_knowledge_embeddings enable row level security;
-- Sin políticas de navegador: el backend autorizado es el único consumidor.
revoke all on public.assistant_knowledge_documents,public.assistant_knowledge_fragments,public.assistant_knowledge_embeddings from public,anon,authenticated,service_role;
grant select on public.assistant_knowledge_documents,public.assistant_knowledge_fragments to service_role;
grant select,insert,update on public.assistant_knowledge_embeddings to service_role;

-- Sólo IDs/versiones/ranking; el backend resuelve contra el corpus revisado en Git.
create function public.assistant_knowledge_search_text(p_query text)
returns jsonb language sql stable security invoker set search_path='' as $$
  with terms as (
    select lexeme from unnest(tsvector_to_array(to_tsvector('spanish'::regconfig,left(coalesce(p_query,''),3000)))) as lexeme
    where lexeme <> all(tsvector_to_array(to_tsvector('spanish'::regconfig,
      'ficticio ficticia ficticios ficticias ensayo prueba pruebas simulador imaginario ejemplo ejercicios ejercicio real reales créditos negocio central burger corresponde escenario información datos guía sistema funciona funcionamiento cómo cuánto cuál cuáles pregunta')))
  ), q as (
    select to_tsquery('simple'::regconfig,string_agg(quote_literal(lexeme),' | ')) as query from terms
  ), active as (
    select distinct on (f.document_id) f.* from public.assistant_knowledge_fragments f
      join public.assistant_knowledge_documents d on d.id=f.document_id and d.classification='synthetic'
      order by f.document_id,f.version desc
  ), matches as (
    select a.document_id as id,a.version,ts_rank(a.search_vector,q.query) as score
      from active a cross join q where a.search_vector @@ q.query
      order by score desc,a.document_id limit 6
  )
  select jsonb_build_object(
    'matches',coalesce((select jsonb_agg(to_jsonb(m) order by m.score desc,m.id) from matches m),'[]'::jsonb),
    'document_count',(select count(*) from active),
    'indexed_count',(select count(*) from active a join public.assistant_knowledge_embeddings e on e.document_id=a.document_id and e.version=a.version and e.model='gemini-embedding-001'));
$$;

-- Distancia coseno exacta: sólo seis fragmentos; ANN/HNSW se evaluará al crecer.
create function public.assistant_knowledge_search_vector(p_embedding extensions.vector(768),p_min_similarity double precision)
returns table(id text,version integer,score double precision)
language sql stable security invoker set search_path='' as $$
  select e.document_id,e.version,1-(e.embedding operator(extensions.<=>) p_embedding) as score
  from public.assistant_knowledge_embeddings e
  join public.assistant_knowledge_documents d on d.id=e.document_id and d.classification='synthetic'
  where e.model='gemini-embedding-001'
    and e.version=(select max(f.version) from public.assistant_knowledge_fragments f where f.document_id=e.document_id)
    and extensions.vector_dims(p_embedding)=768 and extensions.vector_norm(p_embedding)>0
    and 1-(e.embedding operator(extensions.<=>) p_embedding)>=greatest(0.65,coalesce(p_min_similarity,1))
  order by e.embedding operator(extensions.<=>) p_embedding,e.document_id limit 6;
$$;
revoke all on function public.assistant_knowledge_search_text(text),public.assistant_knowledge_search_vector(extensions.vector,double precision) from public,anon,authenticated;
grant execute on function public.assistant_knowledge_search_text(text),public.assistant_knowledge_search_vector(extensions.vector,double precision) to service_role;

-- Material aprobado en synthetic-corpus.server.ts (v1).
insert into public.assistant_knowledge_documents(id,module,classification) values
('demo-catalogo-01','catalogo','synthetic'),
('demo-recetas-01','recetas','synthetic'),
('demo-promociones-01','promociones','synthetic'),
('demo-pedidos-01','pedidos','synthetic'),
('demo-cobros-01','cobros','synthetic'),
('demo-reportes-01','reportes','synthetic');
insert into public.assistant_knowledge_fragments(document_id,version,title,source,content,search_terms) values
('demo-catalogo-01',1,'Catálogo ficticio Aurora','Guía de ensayo: Catálogo','En el negocio imaginario Aurora, los productos de prueba se agrupan en categorías. El producto ficticio Neblina pertenece a la categoría Ejemplos. Este catálogo no corresponde al de La Central Burger.','catalogo producto productos categoria categorias aurora artículos de prueba mercadería mercaderías'),
('demo-recetas-01',1,'Receta ficticia Neblina','Guía de ensayo: Recetas','En una receta de ensayo, Neblina utiliza dos unidades del ingrediente Alfa y una del ingrediente Beta. Sus costos unitarios inventados son 30 y 40 créditos; el costo del ejemplo resulta 100 créditos. No es una receta ni un costo comercial real.','receta recetas ingrediente ingredientes costo costos rendimiento neblina insumo insumos elaboración preparación ficticia'),
('demo-promociones-01',1,'Promoción ficticia Cometa','Guía de ensayo: Promociones','En el ejercicio Cometa, una promoción ficticia descuenta 10% sobre 200 créditos de prueba, dando 180 créditos. Es una regla inventada para evaluar respuestas, no una condición comercial vigente.','promocion promociones descuento descuentos campaña campañas cometa rebaja rebajas oferta ficticia oferta de prueba'),
('demo-pedidos-01',1,'Flujo ficticio de pedidos Lumen','Guía de ensayo: Pedidos','En el simulador Lumen, un pedido ficticio pasa por los estados recibido, preparado y entregado. El estado preparado no representa una entrega. Estos estados son exclusivamente un escenario de ensayo.','pedido pedidos estado del pedido estados del pedido entrega lumen compra simulada no entregado pedido preparado'),
('demo-cobros-01',1,'Cobro ficticio Eclipse','Guía de ensayo: Cobros','En el ejercicio Eclipse, se registra un pago de 70 créditos sobre un total ficticio de 100; el saldo del ejercicio es 30 créditos. No representa cobros, ventas ni medios de pago reales.','cobro cobros pago pagos saldo pendiente saldo de prueba eclipse abonar abonarse abono pendiente'),
('demo-reportes-01',1,'Reporte ficticio Horizonte','Guía de ensayo: Reportes','En el informe ficticio Horizonte, los ingresos de ensayo son 500 créditos y el costo de ensayo 350 créditos. La diferencia del ejemplo es 150 créditos y el margen sobre ingresos es 30%. No contiene resultados reales del negocio.','reporte reportes informe informes margen rentabilidad horizonte ingresos y gastos porcentaje de ganancia margen de ganancia');
