create table public.client_approvals (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 request_id text not null,
 token_hash text not null unique,
 snapshot jsonb not null,
 expires_at timestamptz not null,
 created_at timestamptz not null default now(),
 decision text check (decision in ('Approved','Rejected')),
 approver_name text,
 comments text,
 decided_at timestamptz,
 unique(owner_id,request_id),
 check ((decision is null and decided_at is null) or (decision is not null and decided_at is not null))
);
alter table public.client_approvals enable row level security;
revoke all on public.client_approvals from public, anon, authenticated;
grant all on public.client_approvals to service_role;
