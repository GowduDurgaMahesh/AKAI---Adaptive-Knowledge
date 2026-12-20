-- One conservative account pool across all workspaces and Edge isolates.
-- No user identifiers, keys, model text or history. Unknown outcomes stay locked.
create table akai.price_guard (
 singleton boolean primary key default true check(singleton),
 day_utc date not null default (now() at time zone 'UTC')::date,
 balance integer check(balance >= 0),
 holder uuid,
 suspended boolean not null default false,
 changed_at timestamptz not null default now()
);
alter table akai.price_guard enable row level security;
revoke all on akai.price_guard from public, anon, authenticated;
insert into akai.price_guard(singleton) values(true);

create function public.akai_price_guard(action text,ticket uuid,remaining integer)
returns text language plpgsql security definer set search_path='' as $$
declare
 g akai.price_guard%rowtype;
 today date := (clock_timestamp() at time zone 'UTC')::date;
begin
 select * into strict g from akai.price_guard where singleton for update;
 if g.suspended then return 'suspended'; end if;
 if ticket is null then return 'denied'; end if;
 if action in ('release','suspend') and ticket=g.holder then
   update akai.price_guard set holder=null,suspended=(action='suspend'),changed_at=clock_timestamp() where singleton;
   return 'ok';
 end if;
 if g.holder is not null then return 'busy'; end if;
 if remaining is null or remaining<1 then return 'exhausted'; end if;
 if today=g.day_utc then remaining:=least(remaining,g.balance); end if;
 if remaining<1 then return 'exhausted'; end if;
 if action='status' then return 'ok'; end if;
 if action='reserve' then
   update akai.price_guard set holder=ticket, balance=remaining-1,day_utc=today,changed_at=clock_timestamp() where singleton;
   return 'ok';
 end if;
 return 'denied';
end $$;
revoke all on function public.akai_price_guard(text,uuid,integer) from public, anon, authenticated;
grant execute on function public.akai_price_guard(text,uuid,integer) to service_role;
