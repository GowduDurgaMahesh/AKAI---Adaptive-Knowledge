-- Optional integration for an isolated studio preview after the 16 studio migrations.
-- No project enabled until an administrator inserts its ID into stock_preview.enabled.
begin;
create schema stock_preview;
revoke all on schema stock_preview from public, anon, authenticated;
create table stock_preview.enabled(project uuid primary key references akai.projects(id));
create table stock_preview.items(
 project uuid references stock_preview.enabled(project), sku text, quantity integer not null check(quantity between 0 and 99999),
 version integer not null check(version>0), primary key(project,sku)
);
create table stock_preview.receipts(
 project uuid, actor uuid, operation uuid, sku text not null, quantity integer not null, version integer not null,
 primary key(project,actor,operation), foreign key(project,sku) references stock_preview.items(project,sku)
);
alter table stock_preview.enabled enable row level security;
alter table stock_preview.items enable row level security;
alter table stock_preview.receipts enable row level security;
revoke all on all tables in schema stock_preview from public,anon,authenticated;

create function public.akai_stock(pid uuid, code text default null, amount integer default null,
 expected integer default null, op uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 lvl text; actor_id uuid:=auth.uid(); prior stock_preview.receipts; ver int; result jsonb;
begin
 if exists(select 1 from pg_catalog.pg_policies where schemaname='akai' and policyname='studio_incident_pause')
 then return '{"status":"paused"}'; end if;
 lvl:=akai.access_level(pid);
 if actor_id is null or lvl is null or lvl not in ('owner','editor','viewer') or not exists(
  select 1 from stock_preview.enabled e join akai.projects p on p.id=e.project where e.project=pid and p.state='active')
 then return '{"status":"denied"}'; end if;
 if code is null and amount is null and expected is null and op is null then
  select coalesce(jsonb_agg(jsonb_build_object('sku',sku,'quantity',quantity,'version',version) order by sku),'[]') into result
   from stock_preview.items where project=pid;
  return jsonb_build_object('status','ok','editable',lvl<>'viewer','items',result);
 end if;
 if lvl='viewer' then return '{"status":"denied"}'; end if;
 if code is null or code !~ '^[A-Z0-9][A-Z0-9_-]{0,31}$' or amount is null or amount not between 0 and 99999
  or expected is null or expected<0 or op is null then return '{"status":"invalid"}'; end if;
 perform 1 from stock_preview.enabled where project=pid for update;
 select * into prior from stock_preview.receipts where project=pid and actor=actor_id and operation=op;
 if found then
  if prior.sku<>code or prior.quantity<>amount or prior.version-1<>expected then return '{"status":"mismatch"}'; end if;
  return jsonb_build_object('status','saved','version',prior.version,'replay',true);
 end if;
 select version into ver from stock_preview.items where project=pid and sku=code;
 if coalesce(ver,0)<>expected then return '{"status":"conflict"}'; end if;
 if ver is null and (select count(*) from stock_preview.items where project=pid)>=100 then return '{"status":"full"}'; end if;
 insert into stock_preview.items values(pid,code,amount,expected+1)
 on conflict(project,sku) do update set quantity=excluded.quantity,version=excluded.version;
 insert into stock_preview.receipts values(pid,actor_id,op,code,amount,expected+1);
 return jsonb_build_object('status','saved','version',expected+1,'replay',false);
end $$;
revoke all on function public.akai_stock(uuid,text,integer,integer,uuid) from public,anon,authenticated;
grant execute on function public.akai_stock(uuid,text,integer,integer,uuid) to authenticated;
commit;
