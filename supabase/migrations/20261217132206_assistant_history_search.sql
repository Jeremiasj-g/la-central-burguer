-- Búsqueda literal y paginación por cursor del historial privado.
create function public.assistant_list_conversations(
  p_owner_id uuid,
  p_query text default '',
  p_after_pinned boolean default null,
  p_after_updated_at timestamptz default null,
  p_after_id uuid default null
)
returns table (id uuid, title text, updated_at timestamptz, pinned boolean, archived_at timestamptz)
language plpgsql stable security invoker set search_path = ''
as $$
declare
  search_text text := translate(lower(normalize(btrim(coalesce(p_query, '')), NFD)),
    U&'\0300\0301\0302\0303\0308\0327', '');
begin
  if char_length(coalesce(p_query, '')) > 160
    or num_nonnulls(p_after_pinned, p_after_updated_at, p_after_id) not in (0, 3) then
    raise exception 'Filtros de historial inválidos.' using errcode = '22023';
  end if;

  return query
    select c.id, c.title, c.updated_at, c.pinned, c.archived_at
    from public.assistant_conversations c
    where c.owner_id = p_owner_id
      and p_owner_id = (select auth.uid())
      and c.archived_at is null
      and (search_text = '' or strpos(
        translate(lower(normalize(c.title, NFD)), U&'\0300\0301\0302\0303\0308\0327', ''),
        search_text) > 0)
      and (p_after_id is null or (c.pinned, c.updated_at, c.id) <
        (p_after_pinned, p_after_updated_at, p_after_id))
    order by c.pinned desc, c.updated_at desc, c.id desc
    limit 51;
end;
$$;

revoke execute on function public.assistant_list_conversations(uuid,text,boolean,timestamptz,uuid)
  from public, anon, authenticated;
grant execute on function public.assistant_list_conversations(uuid,text,boolean,timestamptz,uuid)
  to authenticated;
