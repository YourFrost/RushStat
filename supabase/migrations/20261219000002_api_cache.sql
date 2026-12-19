-- Shared cache for upstream (PandaScore) responses + a hard daily cap on upstream calls.
-- Only the service role (edge function) touches these: RLS on, no policies.
create table public.api_cache (
  key text primary key,
  payload jsonb not null,
  status smallint not null default 200,
  fetched_at timestamptz not null default now(),
  ttl_seconds integer not null check (ttl_seconds > 0)
);
create table public.api_budget (
  day date primary key,
  upstream_calls integer not null default 0
);
alter table public.api_cache enable row level security;
alter table public.api_budget enable row level security;
revoke all on public.api_cache, public.api_budget from anon, authenticated;

create function public.reserve_upstream_call(cap integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into public.api_budget (day, upstream_calls) values (current_date, 1)
  on conflict (day) do update set upstream_calls = public.api_budget.upstream_calls + 1
    where public.api_budget.upstream_calls < cap
  returning upstream_calls into n;
  return n is not null;
end $$;
revoke execute on function public.reserve_upstream_call(integer) from public, anon, authenticated;
grant execute on function public.reserve_upstream_call(integer) to service_role;
