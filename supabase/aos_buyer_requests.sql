-- Run this in the Supabase SQL Editor to store website contact form submissions.
create table if not exists public.aos_buyer_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  phone text not null,
  country text not null default '',
  request_type text not null check (request_type in ('Project Inquiry', 'AI Services', 'Question')),
  services jsonb not null default '[]'::jsonb,
  message text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

alter table public.aos_buyer_requests
  add column if not exists country text not null default '';

alter table public.aos_buyer_requests
  add column if not exists read_at timestamptz;

create index if not exists aos_buyer_requests_created_at_idx
  on public.aos_buyer_requests (created_at desc);

alter table public.aos_buyer_requests enable row level security;
revoke all on table public.aos_buyer_requests from anon, authenticated;
grant all on table public.aos_buyer_requests to service_role;

-- No browser access is granted. Website inserts and AOS reads use the server-only
-- Supabase secret/service-role key; AOS reads also require the owner session.
