create table public.billing_subscriptions(
 owner_id uuid primary key references auth.users(id) on delete cascade,
 plan text not null check(plan in ('freelancer','agency','business')),
 provider_id text unique,
 checkout_url text,
 status text not null default 'creating',
 paid_until timestamptz,
 updated_at timestamptz not null default now()
);
alter table public.billing_subscriptions enable row level security;
revoke all on public.billing_subscriptions from public,anon,authenticated;
grant all on public.billing_subscriptions to service_role;
create or replace function public.reserve_analysis() returns boolean
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); n integer; lim integer:=10; tier text;
begin
 if u is null then return false; end if;
 select plan into tier from public.billing_subscriptions where owner_id=u and status='active' and paid_until>now();
 lim:=case tier when 'freelancer' then 100 when 'agency' then 500 when 'business' then 2000 else 10 end;
 insert into public.analysis_usage(owner_id,day,calls) values(u,date_trunc('month',current_date)::date,1)
 on conflict(owner_id,day) do update set calls=public.analysis_usage.calls+1
 where public.analysis_usage.calls < lim returning calls into n;
 return n is not null;
end $$;
create or replace function public.limit_active_projects() returns trigger
language plpgsql security definer set search_path='' as $$
declare tier text; lim integer; old_count integer:=0; new_count integer;
begin
 if jsonb_typeof(new.data->'projects') is distinct from 'array' then raise exception 'Invalid projects array'; end if;
 select plan into tier from public.billing_subscriptions where owner_id=new.owner_id and status='active' and paid_until>now();
 lim:=case tier when 'freelancer' then 5 when 'agency' then 25 when 'business' then 100 else 1 end;
 select count(*) into new_count from jsonb_array_elements(new.data->'projects') p where p->>'status'='Active';
 if tg_op='UPDATE' and jsonb_typeof(old.data->'projects')='array' then
  select count(*) into old_count from jsonb_array_elements(old.data->'projects') p where p->>'status'='Active';
 end if;
 if new_count>lim and new_count>old_count then raise exception 'Active project limit reached for your plan'; end if;
 return new;
end $$;
revoke all on function public.limit_active_projects() from public,anon,authenticated;
create trigger workspace_project_limit before insert or update of data on public.workspace_state for each row execute function public.limit_active_projects();
