create or replace function public.request_customer_history()
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); key_value text; r private.customer_history_requests%rowtype;
begin
 if uid is null then raise exception 'Iniciá sesión' using errcode='42501';end if;
 select private.customer_phone_key(phone) into key_value from public.customer_accounts where user_id=uid for update;
 if key_value is null or key_value !~ '^379[45][0-9]{6}$' then raise exception 'Guardá un teléfono completo de Corrientes en tu perfil.' using errcode='22023';end if;
 select * into r from private.customer_history_requests where user_id=uid and status in ('pending','code_ready','blocked') order by created_at desc,id limit 1 for update;
 if found then return private.history_request_public(r);end if;
 if (select count(*) from private.customer_history_requests where user_id=uid and created_at>now()-interval '24 hours')>=3 then raise exception 'Ya enviaste varias solicitudes. Contactanos o volvé a intentar mañana.' using errcode='22023';end if;
 insert into private.customer_history_requests(user_id,phone_key,created_at,updated_at) values(uid,key_value,clock_timestamp(),clock_timestamp()) returning * into r;
 -- Never disclose whether this number has orders before verification.
 return private.history_request_public(r);
end $$;
