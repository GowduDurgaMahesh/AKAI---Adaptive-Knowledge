-- Redacted activity is derived from current records. No private request bodies.
create function public.akai_activity(pid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid; level0 text:=akai.access_level(pid);
begin
 if coalesce(level0,'') not in ('owner','editor') or not exists(select from akai.projects where id=pid and state='active') then
  return '{"error":404}';
 end if;
 select id into me from akai.accounts where auth_user_id=auth.uid() and state='active' and github_subject=akai.github_id();
 if me is null then return '{"error":404}';end if;
 return jsonb_build_object('items',coalesce((select jsonb_agg(x order by x.stamp desc,x.id) from (
  select * from (
   select id,updated_at stamp,'Task' kind,state outcome,
    case when actor_id=me then 'You' when client_id is not null then 'API client' else 'Member' end actor
   from akai.tasks where project_id=pid and (level0='owner' or actor_id=me)
   union all
   select id,coalesce(decided_at,created_at),'Approval',case when state='pending' and expires_at<=now() then 'expired' else state end,
    case when decided_by=me then 'You' when decided_by is null then 'System' else 'Member' end
   from akai.approvals where project_id=pid and level0='owner' and action='publish'
   union all
   select id,coalesce(verified_at,created_at),'Release',state,'System' from akai.releases where project_id=pid and level0='owner'
  ) events order by stamp desc,id limit 100
 ) x),'[]'::jsonb));
end $$;
revoke all on function public.akai_activity(uuid) from public,anon;
grant execute on function public.akai_activity(uuid) to authenticated;
