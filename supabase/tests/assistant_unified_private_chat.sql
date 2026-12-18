-- DEV only, transactional rollback; test values fictitious.
begin;
do $$
declare
 owner uuid; other_id uuid; cid uuid:=gen_random_uuid(); first uuid:=gen_random_uuid(); second uuid:=gen_random_uuid(); third uuid:=gen_random_uuid(); history jsonb;
begin
 select p.id into owner from public.profiles p where p.active and p.archived_at is null and exists(
 select 1 from public.user_roles ur join public.roles r on r.id=ur.role_id where ur.user_id=p.id and r.code='admin' and r.active) limit 1;
 select p.id into other_id from public.profiles p where p.active and p.archived_at is null and p.id<>owner limit 1;
 if owner is null or other_id is null then raise exception 'Faltan usuarios QA'; end if;
 perform set_config('request.jwt.claim.sub',owner::text,true);
 perform set_config('request.jwt.claims',json_build_object('sub',owner,'role','authenticated')::text,true);
 set local role authenticated;
 perform public.assistant_begin_turn(owner,cid,gen_random_uuid(),first,null,0,'QA ficticio');
 perform public.assistant_finish_turn(owner,cid,first,'QA','completed',null);
 history:=public.assistant_begin_turn_routed(owner,cid,gen_random_uuid(),second,first,2,'QA privado',true);
 if history<>'[]'::jsonb or not exists(select 1 from public.assistant_conversations where id=cid and private_only) then raise exception 'Aislamiento inválido'; end if;
 begin
   perform public.assistant_finish_private_turn(owner,cid,second,'QA','completed',null);
   raise exception 'Cliente puede confirmar respuesta privada';
 exception when insufficient_privilege then null; end;
 reset role;
 set local role service_role;
 perform public.assistant_finish_private_turn(owner,cid,second,'CONFIDENCIAL_FICTICIO','completed',null);
 perform public.assistant_finish_private_turn(owner,cid,second,'CONFIDENCIAL_FICTICIO','completed',null);
 if exists(select 1 from public.assistant_usage where message_id=second) then raise exception 'Se registró consumo inexistente'; end if;
 begin
   perform public.assistant_finish_private_turn(owner,cid,second,'ALTERADO','completed',null);
   raise exception 'Se alteró respuesta confirmada';
 exception when serialization_failure then null; end;
 reset role;
 set local role authenticated;
 if not exists(select 1 from public.assistant_messages where id=second and metadata->>'origin'='private') then raise exception 'No se recupera origen'; end if;
 begin
   update public.assistant_conversations set private_only=false where id=cid;
   raise exception 'Se pudo revertir aislamiento';
 exception when insufficient_privilege then null; end;
 begin
   perform public.assistant_begin_turn(owner,cid,gen_random_uuid(),third,second,4,'QA intento externo');
   raise exception 'Contexto privado enviado';
 exception when insufficient_privilege then null; end;
 begin
   perform public.assistant_begin_turn_routed(owner,cid,gen_random_uuid(),third,second,0,'QA edición externa',false);
   raise exception 'Edición externa permitida';
 exception when insufficient_privilege then null; end;
 history:=public.assistant_begin_turn_routed(owner,cid,gen_random_uuid(),third,second,4,'QA seguimiento',true);
 if history<>'[]'::jsonb then raise exception 'Se recuperó contexto privado'; end if;
 reset role;
 perform set_config('request.jwt.claim.sub',other_id::text,true);
 perform set_config('request.jwt.claims',json_build_object('sub',other_id,'role','authenticated')::text,true);
 set local role authenticated;
 if exists(select 1 from public.assistant_messages where id=second) then raise exception 'Otro usuario ve respuesta privada'; end if;
 reset role;
 if has_function_privilege('anon','public.assistant_begin_turn_routed(uuid,uuid,uuid,uuid,uuid,integer,text,boolean)','execute')
 or has_function_privilege('authenticated','public.assistant_finish_private_turn(uuid,uuid,uuid,text,text,text)','execute') then raise exception 'Permiso excesivo'; end if;
end $$;
select 'assistant_unified_private_chat: OK' as result;
rollback;
