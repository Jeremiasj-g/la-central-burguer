-- Manual historical-order recovery. Phone entry alone is never authorization.
create table private.customer_history_requests (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.customer_accounts(user_id) on delete cascade,
 phone_key text not null check(phone_key ~ '^379[45][0-9]{6}$'),
 status text not null default 'pending' check(status in ('pending','code_ready','blocked','verified','rejected','cancelled')),
 code_hash text,
 attempts integer not null default 0 check(attempts between 0 and 5),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 handled_by uuid references auth.users(id) on delete set null,
 verification_method text check(verification_method in ('code','manual')),
 verification_note text check(length(verification_note)<=500),
 verified_at timestamptz,
 linked_count integer not null default 0 check(linked_count>=0),
 check((status='code_ready')=(code_hash is not null)),
 check((status='verified')=(verified_at is not null))
);
alter table private.customer_history_requests enable row level security;
revoke all on private.customer_history_requests from public,anon,authenticated;
create unique index customer_history_active_user on private.customer_history_requests(user_id) where status in ('pending','code_ready','blocked');
create unique index customer_history_verified_phone on private.customer_history_requests(phone_key) where status='verified';
create index customer_history_user_created on private.customer_history_requests(user_id,created_at desc);
create index customer_history_status_created on private.customer_history_requests(status,created_at desc,id);

create function private.history_request_public(r private.customer_history_requests)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',r.id,'phone',r.phone_key,'status',r.status,'createdAt',r.created_at,'linkedCount',case when r.status='verified' then r.linked_count else 0 end,'phoneMatches',exists(select 1 from public.customer_accounts a where a.user_id=r.user_id and private.customer_phone_key(a.phone)=r.phone_key))
$$;
revoke all on function private.history_request_public(private.customer_history_requests) from public,anon,authenticated;

create function public.my_customer_history_request()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); r private.customer_history_requests%rowtype; key_value text;
begin
 if uid is null then raise exception 'Iniciá sesión' using errcode='42501';end if;
 select private.customer_phone_key(phone) into key_value from public.customer_accounts where user_id=uid;
 select * into r from private.customer_history_requests where user_id=uid and (status in ('pending','code_ready','blocked') or phone_key=key_value)
 order by (status in ('pending','code_ready','blocked')) desc, (status='verified') desc,created_at desc,id limit 1;
 if not found then return null;end if;
 return private.history_request_public(r);
end $$;

create function public.request_customer_history()
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); key_value text; r private.customer_history_requests%rowtype;
begin
 if uid is null then raise exception 'Iniciá sesión' using errcode='42501';end if;
 select private.customer_phone_key(phone) into key_value from public.customer_accounts where user_id=uid for update;
 if key_value is null or key_value !~ '^379[45][0-9]{6}$' then raise exception 'Guardá un teléfono completo de Corrientes en tu perfil.' using errcode='22023';end if;
 select * into r from private.customer_history_requests where user_id=uid and (status in ('pending','code_ready','blocked') or status='verified' and phone_key=key_value) order by created_at desc,id limit 1 for update;
 if found then return private.history_request_public(r);end if;
 if (select count(*) from private.customer_history_requests where user_id=uid and created_at>now()-interval '24 hours')>=3 then raise exception 'Ya enviaste varias solicitudes. Contactanos o volvé a intentar mañana.' using errcode='22023';end if;
 insert into private.customer_history_requests(user_id,phone_key) values(uid,key_value) returning * into r;
 -- Never disclose whether this number has orders before verification.
 return private.history_request_public(r);
end $$;

create function public.cancel_customer_history_request(p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Iniciá sesión' using errcode='42501';end if;
 update private.customer_history_requests set status='cancelled',code_hash=null,updated_at=now() where id=p_id and user_id=auth.uid() and status in ('pending','code_ready','blocked');
 return found;
end $$;

-- Called only after an explicit proof of possession, under the request row lock.
create function private.complete_history_request(p_id uuid,p_method text,p_note text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r private.customer_history_requests%rowtype; n integer; profile_key text;
begin
 select * into r from private.customer_history_requests where id=p_id for update;
 if not found or r.status not in ('pending','code_ready','blocked') then raise exception 'La solicitud ya no está activa.' using errcode='22023';end if;
 select private.customer_phone_key(phone) into profile_key from public.customer_accounts where user_id=r.user_id;
 if profile_key is distinct from r.phone_key then raise exception 'El teléfono del perfil cambió. Cancelá la solicitud y creá otra.' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('history-phone:'||r.phone_key,0));
 if exists(select 1 from private.customer_history_requests where phone_key=r.phone_key and status='verified' and user_id<>r.user_id) then raise exception 'No se pudo completar la vinculación. Contactá al administrador.' using errcode='22023';end if;
 -- Use the phone captured on the order itself, never a mutable customer record.
 -- Only historical unowned orders; no ownership transfers, no automatic future guest claims.
 insert into public.customer_order_links(order_id,user_id)
 select o.id,r.user_id from public.orders o
 where o.source in ('web','admin') and private.customer_phone_key(o.customer_phone)=r.phone_key
 and o.created_at<=clock_timestamp()
 and not exists(select 1 from public.customer_order_links l where l.order_id=o.id)
 order by o.id on conflict(order_id) do nothing;
 get diagnostics n=row_count;
 update private.customer_history_requests set status='verified',code_hash=null,verified_at=now(),updated_at=now(),linked_count=n,verification_method=p_method,verification_note=p_note,
 handled_by=case when p_method='manual' then auth.uid() else handled_by end where id=r.id returning * into r;
 return private.history_request_public(r);
end $$;
revoke all on function private.complete_history_request(uuid,text,text) from public,anon,authenticated;

create function public.verify_customer_history_code(p_id uuid,p_code text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); r private.customer_history_requests%rowtype; key_value text;
begin
 if uid is null then raise exception 'Iniciá sesión' using errcode='42501';end if;
 if p_code is null or p_code !~ '^[0-9]{6}$' then raise exception 'Ingresá los seis dígitos.' using errcode='22023';end if;
 select private.customer_phone_key(phone) into key_value from public.customer_accounts where user_id=uid for update;
 select * into r from private.customer_history_requests where id=p_id and user_id=uid for update;
 if not found then raise exception 'Solicitud inexistente' using errcode='22023';end if;
 if r.status='verified' then return jsonb_build_object('ok',true,'request',private.history_request_public(r));end if;
 if r.status<>'code_ready' or key_value is distinct from r.phone_key then raise exception 'El código no está disponible para este teléfono. Contactanos.' using errcode='22023';end if;
 if extensions.crypt(p_code,r.code_hash) is distinct from r.code_hash then
  update private.customer_history_requests set attempts=attempts+1,status=case when attempts+1>=5 then 'blocked' else 'code_ready' end,code_hash=case when attempts+1>=5 then null else code_hash end,updated_at=now() where id=r.id returning * into r;
  -- Return, do not raise: the failed attempt must commit.
  return jsonb_build_object('ok',false,'request',private.history_request_public(r),'remaining',5-r.attempts);
 end if;
 return jsonb_build_object('ok',true,'request',private.complete_history_request(r.id,'code'));
end $$;

create function public.admin_customer_history_requests(p_status text default 'active',p_search text default '',p_page integer default 1)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare answer jsonb; needle text:=lower(public.unaccent(btrim(coalesce(p_search,''))));
begin
 if auth.uid() is null or not private.is_admin() then raise exception 'No autorizado' using errcode='42501';end if;
 if p_status is null or p_status not in ('active','all','pending','code_ready','blocked','verified','rejected','cancelled') or p_page is null or p_page not between 1 and 100000 or length(needle)>200 then raise exception 'Filtros inválidos' using errcode='22023';end if;
 with filtered as (
 select r.*,a.full_name name,u.email::text email,private.customer_phone_key(a.phone)=r.phone_key phone_matches
 from private.customer_history_requests r join public.customer_accounts a on a.user_id=r.user_id join auth.users u on u.id=r.user_id
 where (p_status='all' or p_status='active' and r.status in ('pending','code_ready','blocked') or r.status=p_status)
 and (needle='' or strpos(lower(public.unaccent(concat_ws(' ',a.full_name,u.email,r.phone_key))),needle)>0 or (needle~'^[+()0-9 .-]+$' and length(private.customer_phone_key(needle))>=6 and strpos(r.phone_key,private.customer_phone_key(needle))>0))
 ), ranked as (select f.*,row_number() over(order by created_at desc,id) pos from filtered f),
 bounds as (select count(*) n from ranked), pages as (select n,least(p_page,greatest(1,ceil(n/10.0)::int)) page from bounds)
 select jsonb_build_object('total',b.n,'page',b.page,'active',(select count(*) from private.customer_history_requests where status in ('pending','code_ready','blocked')),
 'rows',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'userId',r.user_id,'name',r.name,'email',r.email,'phone',r.phone_key,'status',r.status,'createdAt',r.created_at,'updatedAt',r.updated_at,'phoneMatches',r.phone_matches,'attempts',r.attempts,'linkedCount',r.linked_count,'method',r.verification_method,'note',r.verification_note,
 'availableOrders',(select count(*) from public.orders o where o.source in ('web','admin') and private.customer_phone_key(o.customer_phone)=r.phone_key and not exists(select 1 from public.customer_order_links l where l.order_id=o.id)),
 'otherAccountOrders',(select count(*) from public.orders o join public.customer_order_links l on l.order_id=o.id where o.source in ('web','admin') and private.customer_phone_key(o.customer_phone)=r.phone_key and l.user_id<>r.user_id),
 'phoneReserved',exists(select 1 from private.customer_history_requests x where x.phone_key=r.phone_key and x.status='verified' and x.user_id<>r.user_id)) order by r.pos) from ranked r where r.pos between (b.page-1)*10+1 and b.page*10),'[]'::jsonb)) into answer from pages b;
 return answer;
end $$;

create function public.admin_customer_history_action(p_id uuid,p_action text,p_note text default '')
returns jsonb language plpgsql security definer set search_path='' as $$
declare r private.customer_history_requests%rowtype; target_user uuid; key_value text; bytes bytea; n integer; code text;
begin
 if auth.uid() is null or not private.is_admin() then raise exception 'No autorizado' using errcode='42501';end if;
 if p_action is null or p_action not in ('generate','approve','reject','revoke') or length(coalesce(p_note,''))>500 then raise exception 'Acción inválida' using errcode='22023';end if;
 select user_id into target_user from private.customer_history_requests where id=p_id;
 select private.customer_phone_key(phone) into key_value from public.customer_accounts where user_id=target_user for update;
 select * into r from private.customer_history_requests where id=p_id for update;
 if not found or r.status not in ('pending','code_ready','blocked') then raise exception 'La solicitud ya no está activa.' using errcode='22023';end if;
 if p_action='reject' or p_action='revoke' then
  if p_action='revoke' and r.status<>'code_ready' then raise exception 'No hay un código activo.' using errcode='22023';end if;
  update private.customer_history_requests set status=case when p_action='reject' then 'rejected' else 'pending' end,code_hash=null,attempts=0,updated_at=now(),handled_by=auth.uid(),verification_note=nullif(btrim(p_note),'') where id=p_id returning * into r;
  return private.history_request_public(r);
 end if;
 if key_value is distinct from r.phone_key then raise exception 'El teléfono del perfil cambió.' using errcode='22023';end if;
 if exists(select 1 from private.customer_history_requests where phone_key=r.phone_key and status='verified' and user_id<>r.user_id) then raise exception 'El teléfono ya fue verificado por otra cuenta. Revisá el caso.' using errcode='22023';end if;
 if p_action='approve' then
  if length(btrim(coalesce(p_note,'')))<10 then raise exception 'Registrá cómo comprobaste la titularidad (mínimo 10 caracteres).' using errcode='22023';end if;
  return private.complete_history_request(r.id,'manual',btrim(p_note));
 end if;
 -- Cryptographically random 6 digits, including leading zeroes, unbiased.
 loop
  bytes:=extensions.gen_random_bytes(3);
  n:=get_byte(bytes,0)*65536+get_byte(bytes,1)*256+get_byte(bytes,2);
  exit when n<16000000;
 end loop;
 code:=lpad((n%1000000)::text,6,'0');
 update private.customer_history_requests set status='code_ready',code_hash=extensions.crypt(code,extensions.gen_salt('bf',10)),attempts=0,updated_at=now(),handled_by=auth.uid(),verification_note=null where id=p_id;
 return jsonb_build_object('code',code,'id',p_id);
end $$;

revoke execute on function public.my_customer_history_request(),public.request_customer_history(),public.cancel_customer_history_request(uuid),public.verify_customer_history_code(uuid,text),public.admin_customer_history_requests(text,text,integer),public.admin_customer_history_action(uuid,text,text) from public,anon;
grant execute on function public.my_customer_history_request(),public.request_customer_history(),public.cancel_customer_history_request(uuid),public.verify_customer_history_code(uuid,text),public.admin_customer_history_requests(text,text,integer),public.admin_customer_history_action(uuid,text,text) to authenticated;
