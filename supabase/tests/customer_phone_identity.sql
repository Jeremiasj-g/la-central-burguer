-- Run only in DEV; no fixtures persisted.
begin;
do $$ declare v text; a uuid; b uuid; k text; begin
 foreach v in array array['+5493794999001','+543794999001','3794-999001','(03794) 999001','0054 9 3794 999001'] loop
 if private.customer_phone_key(v)<>'3794999001' then raise exception 'normalization failed';end if;end loop;
 if private.customer_phone_key('+54 9 3795 999001')<>'3795999001' or private.customer_phone_key('+54 9 3794 999002')='3794999001' or private.customer_phone_key('+1 3794999001')<>'13794999001' or private.customer_phone_key('37949990010')<>'37949990010' then raise exception 'false grouping';end if;
 select '3795'||lpad(x::text,6,'0') into k from generate_series(990000,990100) x where not exists(select 1 from private.customer_phone_groups g where g.phone_key='3795'||lpad(x::text,6,'0')) limit 1;
 if k is null then raise exception 'no synthetic key';end if;
 insert into public.customers(full_name,phone,normalized_phone) values('QA phone','+549'||k,'549'||k) returning id into a;
 insert into public.customers(full_name,phone,normalized_phone) values('QA phone','+54'||k,'54'||k) on conflict(normalized_phone) do update set phone=excluded.phone returning id into b;
 if a<>b then raise exception 'upsert did not reuse customer';end if;
 if (select normalized_phone from public.customers where id=a)<>k then raise exception 'new key mismatch';end if;
 insert into public.customers(full_name,phone,normalized_phone) values('QA phone',k,k) on conflict on constraint customers_normalized_phone_key do update set phone=excluded.phone returning id into b;
 if a<>b then raise exception 'constraint upsert mismatch';end if;
 if (select count(*) from private.customer_phone_groups where phone_key=k)<>1 then raise exception 'duplicate synthetic customer';end if;
end $$;
select set_config('qa.groups',(select count(*)::text from private.customer_phone_groups where id=representative_id),true);
select set_config('request.jwt.claim.sub',(select p.id::text from public.profiles p join public.user_roles ur on ur.user_id=p.id join public.roles r on r.id=ur.role_id where r.code='admin' and p.active and p.archived_at is null and r.active limit 1),true);
set local role authenticated;
do $$ declare r jsonb; a uuid; begin
 r:=public.admin_customer_directory_page('commercial');
 if (r->>'total')::int<>current_setting('qa.groups')::int then raise exception 'group count mismatch';end if;
 select user_id into a from public.customer_accounts limit 1;
 if a is not null then
 r:=public.admin_customer_crm('registered',a);
 if (r->>'orderTotal')::int<>(select count(*) from public.customer_order_links where user_id=a) then raise exception 'account isolation mismatch';end if;
 end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
do $$ begin begin perform public.admin_customer_directory_page('commercial');raise exception 'unauthorized directory';exception when insufficient_privilege then null;end;end $$;
reset role;
rollback;
