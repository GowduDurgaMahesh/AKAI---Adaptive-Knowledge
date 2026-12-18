-- Incident command for this exact schema only. Execute as owner after approval.
begin;
set local lock_timeout='3s';
do $$
begin
 if not (has_function_privilege('authenticated','public.akai_access(text,jsonb)','execute')
  and has_function_privilege('authenticated','public.akai_activity(uuid)','execute')
  and has_function_privilege('authenticated','public.akai_routing(text,text,jsonb)','execute')
  and has_function_privilege('anon','public.akai_client(text,text,jsonb)','execute'))
 then raise exception 'Expected active grants missing. Reconcile first.'; end if;
end $$;
do $$
declare t text;
begin
 foreach t in array array['projects','tasks','messages','revisions','runs','artifacts','document_versions',
 'revision_docs','requirements','topics','sources','passages','checks','findings','releases']
 loop
  execute format('create policy studio_incident_pause on akai.%I as restrictive for select to authenticated using(false)',t);
 end loop;
end $$;
revoke execute on function public.akai_access(text,jsonb), public.akai_activity(uuid), public.akai_routing(text,text,jsonb) from authenticated;
revoke execute on function public.akai_client(text,text,jsonb) from anon;
do $$
begin
 if exists(select 1 from pg_proc f cross join (values ('anon'),('authenticated')) as roles(r)
  where f.pronamespace='public'::regnamespace and f.proname in ('akai_access','akai_activity','akai_client','akai_routing')
  and has_function_privilege(r::name,f.oid,'execute'))
 then raise exception 'Unexpected effective grants. Escalate to database owner.'; end if;
end $$;
commit;
