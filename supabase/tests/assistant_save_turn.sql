-- Ejecutar en central-burguer-dev como postgres. Datos sintéticos y rollback.
begin;
do $$
declare
  admin uuid;
  other_user uuid;
  chat uuid := gen_random_uuid();
  question_id uuid := gen_random_uuid();
  answer_id uuid := gen_random_uuid();
  next_q uuid := gen_random_uuid();
  next_a uuid := gen_random_uuid();
  edited_q uuid := gen_random_uuid();
  edited_a uuid := gen_random_uuid();
  result jsonb;
begin
  select p.id into admin from public.profiles p join auth.users u on u.id=p.id
  where p.active and p.archived_at is null and exists (
    select 1 from public.user_roles ur join public.roles r on r.id=ur.role_id
    where ur.user_id=p.id and r.code='admin' and r.active
  ) limit 1;
  select p.id into other_user from public.profiles p join auth.users u on u.id=p.id
  where p.active and p.archived_at is null and not exists (
    select 1 from public.user_roles ur join public.roles r on r.id=ur.role_id
    where ur.user_id=p.id and r.code='admin' and r.active
  ) limit 1;
  if admin is null or other_user is null then raise exception 'Faltan usuarios de prueba activos.'; end if;
  perform set_config('request.jwt.claim.sub',admin::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',admin,'role','authenticated')::text,true);
  set local role authenticated;
  result:=public.assistant_save_turn(admin,chat,question_id,answer_id,null,0,'QA sintético','680000','completed',null);
  if result->>'owner_id'<>admin::text or result->>'id'<>chat::text then raise exception 'Dueño incorrecto'; end if;
  perform public.assistant_save_turn(admin,chat,question_id,answer_id,null,0,'QA sintético','680000','completed',null);
  if (select count(*) from public.assistant_messages where conversation_id=chat)<>2 then raise exception 'Duplicación'; end if;
  perform public.assistant_save_turn(admin,chat,next_q,next_a,answer_id,2,'Segundo turno','Parcial','interrupted','Detenida');
  if (select count(*) from public.assistant_messages where conversation_id=chat)<>4 then raise exception 'No anexó turno'; end if;
  begin
    perform public.assistant_save_turn(admin,chat,gen_random_uuid(),gen_random_uuid(),answer_id,2,'QA obsoleto','QA','completed',null);
    raise exception 'Aceptó versión obsoleta';
  exception when serialization_failure then null; end;
  begin
    perform public.assistant_save_turn(admin,chat,gen_random_uuid(),gen_random_uuid(),next_a,0,'','QA','completed',null);
    raise exception 'Aceptó pregunta vacía';
  exception when invalid_parameter_value then null; end;
  if (select count(*) from public.assistant_messages where conversation_id=chat)<>4 then raise exception 'Cambio parcial'; end if;
  begin
    perform public.assistant_save_turn(admin,chat,question_id,gen_random_uuid(),next_a,2,'Duplicado','QA','completed',null);
    raise exception 'Aceptó ID duplicado';
  exception when unique_violation then null; end;
  if (select count(*) from public.assistant_messages where conversation_id=chat)<>4 then raise exception 'No revirtió edición fallida'; end if;
  perform public.assistant_save_turn(admin,chat,edited_q,edited_a,next_a,2,'Turno editado','','error','Sin respuesta');
  if (select count(*) from public.assistant_messages where conversation_id=chat)<>4
    or not exists(select 1 from public.assistant_messages where id=question_id)
    or exists(select 1 from public.assistant_messages where id=next_a)
    or not exists(select 1 from public.assistant_messages where id=edited_a and status='error')
  then raise exception 'Edición incoherente'; end if;

  perform set_config('request.jwt.claim.sub',other_user::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',other_user,'role','authenticated')::text,true);
  begin
    perform public.assistant_save_turn(admin,chat,gen_random_uuid(),gen_random_uuid(),edited_a,4,'QA','QA','completed',null);
    raise exception 'Aceptó dueño ajeno';
  exception when insufficient_privilege then null; end;
  begin
    perform public.assistant_save_turn(other_user,gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),null,0,'QA','QA','completed',null);
    raise exception 'Aceptó no admin';
  exception when insufficient_privilege then null; end;
  reset role;
  set local role anon;
  begin
    perform public.assistant_save_turn(admin,chat,gen_random_uuid(),gen_random_uuid(),edited_a,4,'QA','QA','completed',null);
    raise exception 'Aceptó anónimo';
  exception when insufficient_privilege then null; end;
  reset role;
end $$;
select 'assistant_save_turn: OK' as result;
rollback;
