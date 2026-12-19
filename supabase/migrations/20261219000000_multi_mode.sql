-- RushStat "Multi" mode: friend groups + tournament predictions.
-- Rules enforced in the database (RLS), not only in the UI:
--  * predictions are locked once the match starts (insert/update/delete refused)
--  * other members' predictions stay hidden until the match starts (no copying)

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 30),
  created_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 40),
  invite_code text not null unique default encode(extensions.gen_random_bytes(5), 'hex'),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index on public.group_members (user_id);

-- Mirror of provider matches (written by the sync job with the service role only).
create table public.matches (
  id text primary key,
  tournament text not null,
  team_a text not null,
  team_b text not null,
  best_of smallint not null check (best_of in (1, 3, 5)),
  starts_at timestamptz not null,
  status text not null default 'upcoming' check (status in ('upcoming', 'finished')),
  winner text check (winner in ('A', 'B')),
  score_a smallint,
  score_b smallint
);

create table public.predictions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  match_id text not null references public.matches (id) on delete cascade,
  pick text not null check (pick in ('A', 'B')),
  score_a smallint check (score_a between 0 and 3),
  score_b smallint check (score_b between 0 and 3),
  updated_at timestamptz not null default now(),
  unique (group_id, user_id, match_id),
  check ((score_a is null) = (score_b is null))
);
create index on public.predictions (match_id);
create index on public.predictions (user_id);

-- ---------- helpers (security definer, locked search_path) ----------
create function public.is_group_member(gid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members
                 where group_id = gid and user_id = (select auth.uid()));
$$;

create function public.shares_group(uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members a
    join public.group_members b on a.group_id = b.group_id
    where a.user_id = (select auth.uid()) and b.user_id = uid);
$$;

create function public.match_open(mid text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.matches where id = mid and starts_at > now());
$$;

create function public.match_started(mid text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.matches where id = mid and starts_at <= now());
$$;

-- Profile auto-created at sign-up.
create function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(left(new.raw_user_meta_data ->> 'display_name', 30), ''), 'Joueur ' || left(new.id::text, 4)));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Group creator becomes a member.
create function public.add_owner_as_member()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.group_members (group_id, user_id) values (new.id, new.owner_id);
  return new;
end $$;
create trigger on_group_created after insert on public.groups
  for each row execute function public.add_owner_as_member();

-- Join by invite code (non-members cannot read `groups`, hence an RPC).
create function public.join_group(code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare gid uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select id into gid from public.groups where invite_code = lower(trim(code));
  if gid is null then raise exception 'invalid invite code'; end if;
  insert into public.group_members (group_id, user_id) values (gid, auth.uid())
    on conflict do nothing;
  return gid;
end $$;

create function public.touch_prediction()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger predictions_touch before update on public.predictions
  for each row execute function public.touch_prediction();

-- Leaderboard: 3 pts correct winner, +2 exact score. RLS applies (security_invoker).
create view public.group_leaderboard with (security_invoker = true) as
select gm.group_id, gm.user_id, pr.display_name,
  count(m.id) filter (where m.status = 'finished') as played,
  coalesce(sum(case when m.status = 'finished' and p.pick = m.winner then 3 else 0 end), 0)
  + coalesce(sum(case when m.status = 'finished' and p.score_a = m.score_a and p.score_b = m.score_b then 2 else 0 end), 0) as points
from public.group_members gm
join public.profiles pr on pr.id = gm.user_id
left join public.predictions p on p.group_id = gm.group_id and p.user_id = gm.user_id
left join public.matches m on m.id = p.match_id
group by gm.group_id, gm.user_id, pr.display_name;

-- ---------- RLS ----------
alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.matches enable row level security;
alter table public.predictions enable row level security;

create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.shares_group(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy groups_select on public.groups for select to authenticated
  using (public.is_group_member(id));
create policy groups_insert on public.groups for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy groups_update on public.groups for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy groups_delete on public.groups for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy members_select on public.group_members for select to authenticated
  using (public.is_group_member(group_id));
create policy members_leave on public.group_members for delete to authenticated
  using (user_id = (select auth.uid()));
-- no insert policy: joining goes through join_group() / the owner trigger.

create policy matches_select on public.matches for select to authenticated using (true);

create policy predictions_select on public.predictions for select to authenticated
  using (public.is_group_member(group_id)
         and (user_id = (select auth.uid()) or public.match_started(match_id)));
create policy predictions_insert on public.predictions for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_group_member(group_id) and public.match_open(match_id));
create policy predictions_update on public.predictions for update to authenticated
  using (user_id = (select auth.uid()) and public.match_open(match_id))
  with check (user_id = (select auth.uid()) and public.is_group_member(group_id) and public.match_open(match_id));
create policy predictions_delete on public.predictions for delete to authenticated
  using (user_id = (select auth.uid()) and public.match_open(match_id));

-- ---------- privileges ----------
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from public, anon;
grant select on public.group_leaderboard to authenticated;
grant execute on function public.join_group(text) to authenticated;
grant execute on function public.is_group_member(uuid), public.shares_group(uuid),
  public.match_open(text), public.match_started(text) to authenticated;
