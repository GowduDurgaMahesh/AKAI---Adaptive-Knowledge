-- Only after validating the recorded pre-incident grants and receiving recovery approval.
begin;
set local lock_timeout='3s';
do $$
declare t text;
begin
 foreach t in array array['projects','tasks','messages','revisions','runs','artifacts','document_versions',
 'revision_docs','requirements','topics','sources','passages','checks','findings','releases']
 loop
  execute format('drop policy studio_incident_pause on akai.%I',t);
 end loop;
end $$;
grant execute on function public.akai_access(text,jsonb), public.akai_activity(uuid), public.akai_routing(text,text,jsonb) to authenticated;
grant execute on function public.akai_client(text,text,jsonb) to anon;
commit;
