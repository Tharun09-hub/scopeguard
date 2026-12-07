-- Initial single-owner workspace schema; never run against existing production data without review.
create table public.workspace_state (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 2000000),
  updated_at timestamptz not null default now()
);
alter table public.workspace_state enable row level security;
revoke all on public.workspace_state from anon;
grant select, insert, update, delete on public.workspace_state to authenticated;
create policy owner_read on public.workspace_state for select to authenticated using (owner_id = (select auth.uid()));
create policy owner_insert on public.workspace_state for insert to authenticated with check (owner_id = (select auth.uid()));
create policy owner_update on public.workspace_state for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy owner_delete on public.workspace_state for delete to authenticated using (owner_id = (select auth.uid()));
create table public.analysis_usage (
 owner_id uuid references auth.users(id) on delete cascade,
 day date not null default current_date,
 calls integer not null default 0 check (calls >= 0),
 primary key(owner_id,day)
);
alter table public.analysis_usage enable row level security;
revoke all on public.analysis_usage from anon, authenticated;
create or replace function public.reserve_analysis() returns boolean
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); n integer;
begin
 if u is null then return false; end if;
 insert into public.analysis_usage(owner_id,day,calls) values(u,current_date,1)
 on conflict(owner_id,day) do update set calls=public.analysis_usage.calls+1 
 where public.analysis_usage.calls < 10 returning calls into n;
 return n is not null;
end $$;
revoke all on function public.reserve_analysis() from public;
grant execute on function public.reserve_analysis() to authenticated;
