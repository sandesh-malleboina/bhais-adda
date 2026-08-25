-- ============================================================================
-- Bhai's Adda — full database setup.
-- Paste this whole file into the Supabase SQL editor and run it once.
-- Safe to re-run: everything is idempotent.
-- ============================================================================

-- ---------------------------------------------------------------- tables ----

create table if not exists public.profiles (
  id            uuid primary key references auth.users on delete cascade,
  display_name  text not null,
  avatar_url    text,
  emoji         text,
  status        text,
  lat           double precision,
  lng           double precision,
  area_label    text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.communities (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  slug         text not null unique,
  center_lat   double precision not null default 12.9716,
  center_lng   double precision not null default 77.5946,
  default_zoom int  not null default 11,
  created_by   uuid references auth.users on delete set null,
  created_at   timestamptz not null default now()
);

create table if not exists public.memberships (
  community_id uuid not null references public.communities on delete cascade,
  user_id      uuid not null references auth.users on delete cascade,
  role         text not null default 'member' check (role in ('leader','member')),
  joined_at    timestamptz not null default now(),
  primary key (community_id, user_id)
);

create table if not exists public.invites (
  token        text primary key,
  community_id uuid not null references public.communities on delete cascade,
  created_by   uuid references auth.users on delete set null,
  note         text,
  max_uses     int  not null default 1,
  uses         int  not null default 0,
  expires_at   timestamptz not null default (now() + interval '7 days'),
  revoked      boolean not null default false,
  created_at   timestamptz not null default now()
);

create table if not exists public.invite_redemptions (
  token       text not null references public.invites on delete cascade,
  user_id     uuid not null references auth.users on delete cascade,
  redeemed_at timestamptz not null default now(),
  primary key (token, user_id)
);

create table if not exists public.events (
  id           uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities on delete cascade,
  author_id    uuid not null references auth.users on delete cascade,
  kind         text not null default 'other',
  title        text not null,
  description  text not null default '',
  starts_on    date not null,
  starts_at    time,
  ups          int  not null default 0,
  downs        int  not null default 0,
  created_at   timestamptz not null default now()
);

create table if not exists public.event_votes (
  event_id uuid not null references public.events on delete cascade,
  user_id  uuid not null references auth.users on delete cascade,
  value    smallint not null check (value in (-1, 1)),
  primary key (event_id, user_id)
);

create table if not exists public.app_admins (
  email text primary key
);

create index if not exists idx_memberships_user   on public.memberships (user_id);
create index if not exists idx_events_community    on public.events (community_id, starts_on desc);
create index if not exists idx_event_votes_user    on public.event_votes (user_id);
create index if not exists idx_invites_community   on public.invites (community_id);

-- ------------------------------------------------------- helper functions ----
-- All SECURITY DEFINER so RLS policies can call them without recursing back
-- into the table being protected.

create or replace function public.is_member(c uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from memberships m where m.community_id = c and m.user_id = auth.uid()
  );
$$;

create or replace function public.is_leader(c uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from memberships m
    where m.community_id = c and m.user_id = auth.uid() and m.role = 'leader'
  );
$$;

create or replace function public.shares_community(u uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from memberships mine
    join memberships theirs on theirs.community_id = mine.community_id
    where mine.user_id = auth.uid() and theirs.user_id = u
  );
$$;

create or replace function public.is_app_admin() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from app_admins a
    where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

create or replace function public.event_community(e uuid) returns uuid
language sql security definer stable set search_path = public as $$
  select community_id from events where id = e;
$$;

-- ---------------------------------------------------------------- triggers ---

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists trg_profiles_touch on public.profiles;
create trigger trg_profiles_touch before update on public.profiles
for each row execute function public.touch_updated_at();

-- Whoever creates a community is its first leader.
create or replace function public.community_creator_is_leader() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into memberships (community_id, user_id, role)
  values (new.id, new.created_by, 'leader')
  on conflict (community_id, user_id) do update set role = 'leader';
  return new;
end $$;

drop trigger if exists trg_community_leader on public.communities;
create trigger trg_community_leader after insert on public.communities
for each row when (new.created_by is not null)
execute function public.community_creator_is_leader();

-- Vote counts live denormalised on events, so reading a board is one query.
create or replace function public.recount_event_votes() returns trigger
language plpgsql security definer set search_path = public as $$
declare eid uuid;
begin
  eid := coalesce(new.event_id, old.event_id);
  update events e set
    ups   = (select count(*) from event_votes v where v.event_id = eid and v.value = 1),
    downs = (select count(*) from event_votes v where v.event_id = eid and v.value = -1)
  where e.id = eid;
  return null;
end $$;

drop trigger if exists trg_recount_votes on public.event_votes;
create trigger trg_recount_votes after insert or update or delete on public.event_votes
for each row execute function public.recount_event_votes();

-- --------------------------------------------------------- invite redemption -
-- The ONE privileged operation. Callable only by the service role, from
-- /api/join — never from the browser, or members could join themselves.

create or replace function public.redeem_invite(p_token text, p_user uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  inv     record;
  comm    record;
  already boolean;
begin
  select * into inv from invites where token = p_token for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  if inv.revoked then return jsonb_build_object('ok', false, 'reason', 'revoked'); end if;
  if inv.expires_at < now() then return jsonb_build_object('ok', false, 'reason', 'expired'); end if;

  select * into comm from communities where id = inv.community_id;
  if not found then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;

  select exists (
    select 1 from memberships m
    where m.community_id = inv.community_id and m.user_id = p_user
  ) into already;

  -- Idempotent: redeeming a link you already used is a silent success.
  if already then
    return jsonb_build_object('ok', true, 'already', true, 'slug', comm.slug, 'name', comm.name);
  end if;

  if inv.uses >= inv.max_uses then
    return jsonb_build_object('ok', false, 'reason', 'used_up');
  end if;

  insert into memberships (community_id, user_id, role)
  values (inv.community_id, p_user, 'member');

  insert into invite_redemptions (token, user_id)
  values (p_token, p_user) on conflict do nothing;

  update invites set uses = uses + 1 where token = p_token;

  return jsonb_build_object('ok', true, 'already', false, 'slug', comm.slug, 'name', comm.name);
end $$;

-- Locked to the service role: if `authenticated` could call this, any member
-- could add themselves to any community.
revoke all on function public.redeem_invite(text, uuid) from public, anon, authenticated;
grant execute on function public.redeem_invite(text, uuid) to service_role;

-- -------------------------------------------------------------------- views --
-- security_invoker = true means these respect the caller's RLS, not the owner's.

create or replace view public.community_members
with (security_invoker = true) as
select m.community_id, m.user_id, m.role, m.joined_at,
       p.display_name, p.avatar_url, p.emoji, p.status, p.lat, p.lng, p.area_label
from public.memberships m
join public.profiles p on p.id = m.user_id;

create or replace view public.events_with_author
with (security_invoker = true) as
select e.*, p.display_name as author_name, p.avatar_url as author_avatar
from public.events e
left join public.profiles p on p.id = e.author_id;

-- ----------------------------------------------------------------- RLS ------

alter table public.profiles           enable row level security;
alter table public.communities        enable row level security;
alter table public.memberships        enable row level security;
alter table public.invites            enable row level security;
alter table public.invite_redemptions enable row level security;
alter table public.events             enable row level security;
alter table public.event_votes        enable row level security;
alter table public.app_admins         enable row level security;

-- profiles: yourself, plus anyone who shares a community with you.
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_community(id));

drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self on public.profiles for insert to authenticated
  with check (id = auth.uid());

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists profiles_delete_self on public.profiles;
create policy profiles_delete_self on public.profiles for delete to authenticated
  using (id = auth.uid());

-- communities: only ones you belong to. Only super admins create them.
drop policy if exists communities_read on public.communities;
create policy communities_read on public.communities for select to authenticated
  using (public.is_member(id) or public.is_app_admin());

drop policy if exists communities_insert_admin on public.communities;
create policy communities_insert_admin on public.communities for insert to authenticated
  with check (public.is_app_admin() and created_by = auth.uid());

drop policy if exists communities_update_leader on public.communities;
create policy communities_update_leader on public.communities for update to authenticated
  using (public.is_leader(id)) with check (public.is_leader(id));

-- memberships: readable by fellow members. No client INSERT at all — joining
-- happens only through redeem_invite() via the service role.
drop policy if exists memberships_read on public.memberships;
create policy memberships_read on public.memberships for select to authenticated
  using (public.is_member(community_id));

drop policy if exists memberships_update_leader on public.memberships;
create policy memberships_update_leader on public.memberships for update to authenticated
  using (public.is_leader(community_id)) with check (public.is_leader(community_id));

drop policy if exists memberships_delete on public.memberships;
create policy memberships_delete on public.memberships for delete to authenticated
  using (user_id = auth.uid() or public.is_leader(community_id));

-- invites: leaders of that community only. Nobody else can read a token.
drop policy if exists invites_leader_all on public.invites;
create policy invites_leader_all on public.invites for all to authenticated
  using (public.is_leader(community_id))
  with check (public.is_leader(community_id) and created_by = auth.uid());

drop policy if exists redemptions_leader_read on public.invite_redemptions;
create policy redemptions_leader_read on public.invite_redemptions for select to authenticated
  using (exists (
    select 1 from public.invites i
    where i.token = invite_redemptions.token and public.is_leader(i.community_id)
  ));

-- events: members read and post; authors and leaders delete.
drop policy if exists events_read on public.events;
create policy events_read on public.events for select to authenticated
  using (public.is_member(community_id));

drop policy if exists events_insert on public.events;
create policy events_insert on public.events for insert to authenticated
  with check (public.is_member(community_id) and author_id = auth.uid());

drop policy if exists events_delete on public.events;
create policy events_delete on public.events for delete to authenticated
  using (author_id = auth.uid() or public.is_leader(community_id));

-- votes: one per person per event, only your own.
drop policy if exists votes_read on public.event_votes;
create policy votes_read on public.event_votes for select to authenticated
  using (public.is_member(public.event_community(event_id)));

drop policy if exists votes_write on public.event_votes;
create policy votes_write on public.event_votes for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.is_member(public.event_community(event_id)));

-- app_admins: you can only ever see your own row, which is how the client
-- discovers whether it should show /admin.
drop policy if exists admins_read_self on public.app_admins;
create policy admins_read_self on public.app_admins for select to authenticated
  using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- --------------------------------------------------------------- storage ----

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do update set public = true;

drop policy if exists avatars_public_read on storage.objects;
create policy avatars_public_read on storage.objects for select
  using (bucket_id = 'avatars');

drop policy if exists avatars_own_insert on storage.objects;
create policy avatars_own_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and name = auth.uid()::text || '.jpg');

drop policy if exists avatars_own_update on storage.objects;
create policy avatars_own_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and name = auth.uid()::text || '.jpg')
  with check (bucket_id = 'avatars' and name = auth.uid()::text || '.jpg');

drop policy if exists avatars_own_delete on storage.objects;
create policy avatars_own_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and name = auth.uid()::text || '.jpg');

-- ----------------------------------------------------------------- grants ----
-- Supabase's default privileges normally cover this, but being explicit means a
-- fresh project cannot fail with a confusing "permission denied for table".
-- Safe, because the RLS policies above are what actually decide who sees what.

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on public.community_members, public.events_with_author to authenticated;

-- ===== Migration 001: social features (kept in sync — see migrations/001_social.sql) =====
-- ============================================================================
-- Migration 001 — away dates, card extras, RSVP + ghosters, feedback, editing.
-- Paste into the Supabase SQL editor and Run. Idempotent, safe to re-run.
-- ============================================================================

-- Out-of-town marker: the pin dims and the card says "away till …".
alter table public.profiles add column if not exists away_until date;

-- Optional extras on a plan card. All nullable, all invisible when empty.
alter table public.events add column if not exists venue        text;
alter table public.events add column if not exists link         text;  -- tickets/booking
alter table public.events add column if not exists pay_link     text;  -- GPay/PhonePe split
alter table public.events add column if not exists photos_link  text;  -- album after the event
alter table public.events add column if not exists edited_at    timestamptz;

-- The author may edit their card until the event day has passed.
create or replace function public.event_upcoming(e uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select starts_on >= current_date from events where id = e;
$$;

drop policy if exists events_update_author on public.events;
create policy events_update_author on public.events for update to authenticated
  using (author_id = auth.uid() and starts_on >= current_date)
  with check (author_id = auth.uid());


-- community_members must expose the new away_until column.
create or replace view public.community_members
with (security_invoker = true) as
select m.community_id, m.user_id, m.role, m.joined_at,
       p.display_name, p.avatar_url, p.emoji, p.status, p.lat, p.lng,
       p.area_label, p.away_until
from public.memberships m
join public.profiles p on p.id = m.user_id;

-- ------------------------------------------------------------ RSVPs ---------
-- "I'm coming" is one-time BY THE DATABASE: authenticated users get INSERT
-- (own row only) and column-limited UPDATE of `ghosted` (author, after the
-- event). No delete grant, no policy that allows taking it back.

create table if not exists public.event_rsvps (
  event_id   uuid not null references public.events on delete cascade,
  user_id    uuid not null references auth.users on delete cascade,
  ghosted    boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

alter table public.event_rsvps enable row level security;

grant select on public.event_rsvps to authenticated;
grant insert (event_id, user_id) on public.event_rsvps to authenticated;
grant update (ghosted) on public.event_rsvps to authenticated;

drop policy if exists rsvps_read on public.event_rsvps;
create policy rsvps_read on public.event_rsvps for select to authenticated
  using (public.is_member(public.event_community(event_id)));

drop policy if exists rsvps_insert_self on public.event_rsvps;
create policy rsvps_insert_self on public.event_rsvps for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.is_member(public.event_community(event_id))
    and public.event_upcoming(event_id)
  );

-- Only the event's author, and only once the event day has passed.
create or replace function public.can_mark_ghosts(e uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from events
    where id = e and author_id = auth.uid() and starts_on < current_date
  );
$$;

drop policy if exists rsvps_ghost_mark on public.event_rsvps;
create policy rsvps_ghost_mark on public.event_rsvps for update to authenticated
  using (public.can_mark_ghosts(event_id))
  with check (public.can_mark_ghosts(event_id));

-- Attendance joined to names, and the leaderboard.
create or replace view public.event_rsvps_with_profile
with (security_invoker = true) as
select r.event_id, r.user_id, r.ghosted, r.created_at,
       p.display_name, p.avatar_url
from public.event_rsvps r
left join public.profiles p on p.id = r.user_id;

create or replace view public.community_ghosters
with (security_invoker = true) as
select e.community_id, r.user_id, p.display_name, p.avatar_url,
       count(*)::int as ghost_count
from public.event_rsvps r
join public.events e on e.id = r.event_id
left join public.profiles p on p.id = r.user_id
where r.ghosted
group by e.community_id, r.user_id, p.display_name, p.avatar_url;

grant select on public.event_rsvps_with_profile, public.community_ghosters to authenticated;

-- --------------------------------------------------------- feedback ---------
-- The "need a feature? tell us" box. Members write; super admins read all;
-- you can always see what you yourself sent.

create table if not exists public.feedback (
  id           uuid primary key default gen_random_uuid(),
  author_id    uuid references auth.users on delete set null,
  community_id uuid references public.communities on delete set null,
  body         text not null check (char_length(body) between 3 and 1000),
  created_at   timestamptz not null default now()
);

alter table public.feedback enable row level security;
grant select, insert on public.feedback to authenticated;

drop policy if exists feedback_insert on public.feedback;
create policy feedback_insert on public.feedback for insert to authenticated
  with check (author_id = auth.uid());

drop policy if exists feedback_read on public.feedback;
create policy feedback_read on public.feedback for select to authenticated
  using (author_id = auth.uid() or public.is_app_admin());

-- ===== Migration 002: leadership (kept in sync — see migrations/002_leadership.sql) =====
-- ============================================================================
-- Migration 002 — single-leader model, super-leader powers, safe exits.
-- Paste into the Supabase SQL editor and Run. Idempotent.
-- ============================================================================

-- Exactly one leader per community, enforced by the database.
-- (If any community currently has two leaders, keep the earliest one.)
with ranked as (
  select community_id, user_id,
         row_number() over (partition by community_id order by joined_at) as rn
  from public.memberships where role = 'leader'
)
update public.memberships m set role = 'member'
from ranked r
where m.community_id = r.community_id and m.user_id = r.user_id
  and m.role = 'leader' and r.rn > 1;

create unique index if not exists one_leader_per_community
  on public.memberships (community_id) where (role = 'leader');

-- ------------------------------------------------- super-leader everywhere --
-- The app admin can see and moderate everything, member or not.

drop policy if exists memberships_read on public.memberships;
create policy memberships_read on public.memberships for select to authenticated
  using (public.is_member(community_id) or public.is_app_admin());

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_community(id) or public.is_app_admin());

drop policy if exists events_read on public.events;
create policy events_read on public.events for select to authenticated
  using (public.is_member(community_id) or public.is_app_admin());

drop policy if exists events_delete on public.events;
create policy events_delete on public.events for delete to authenticated
  using (author_id = auth.uid() or public.is_leader(community_id) or public.is_app_admin());

drop policy if exists invites_leader_all on public.invites;
create policy invites_leader_all on public.invites for all to authenticated
  using (public.is_leader(community_id) or public.is_app_admin())
  with check ((public.is_leader(community_id) or public.is_app_admin()) and created_by = auth.uid());

drop policy if exists communities_update_leader on public.communities;
create policy communities_update_leader on public.communities for update to authenticated
  using (public.is_leader(id) or public.is_app_admin())
  with check (public.is_leader(id) or public.is_app_admin());

drop policy if exists communities_delete_admin on public.communities;
create policy communities_delete_admin on public.communities for delete to authenticated
  using (public.is_app_admin());

-- Role changes never happen through plain UPDATE any more — only through
-- transfer_leadership() below. Kicking stays: self-leave is handled by
-- leave_community(), leaders and the super leader can remove members.
drop policy if exists memberships_update_leader on public.memberships;

drop policy if exists memberships_delete on public.memberships;
create policy memberships_delete on public.memberships for delete to authenticated
  using (
    (user_id = auth.uid() and role <> 'leader')     -- members may leave freely
    or ((public.is_leader(community_id) or public.is_app_admin()) and role <> 'leader')
  );

-- --------------------------------------------------------------- transfers --

create or replace function public.transfer_leadership(
  p_community uuid,
  p_new_leader uuid,
  p_leave boolean default false
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  caller uuid := auth.uid();
  caller_is_admin boolean;
  caller_is_leader boolean;
begin
  select public.is_app_admin() into caller_is_admin;
  select exists (
    select 1 from memberships
    where community_id = p_community and user_id = caller and role = 'leader'
  ) into caller_is_leader;

  if not (caller_is_admin or caller_is_leader) then
    return jsonb_build_object('ok', false, 'reason', 'not_allowed');
  end if;

  if not exists (
    select 1 from memberships where community_id = p_community and user_id = p_new_leader
  ) then
    return jsonb_build_object('ok', false, 'reason', 'not_a_member');
  end if;

  -- Old leader steps down (or out), new one steps up — one transaction.
  if p_leave and caller_is_leader then
    delete from memberships where community_id = p_community and user_id = caller;
  else
    update memberships set role = 'member'
    where community_id = p_community and role = 'leader';
  end if;

  update memberships set role = 'leader'
  where community_id = p_community and user_id = p_new_leader;

  return jsonb_build_object('ok', true);
end $$;

create or replace function public.leave_community(p_community uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  caller uuid := auth.uid();
  my_role text;
  member_count int;
begin
  select role into my_role from memberships
  where community_id = p_community and user_id = caller;
  if my_role is null then
    return jsonb_build_object('ok', false, 'reason', 'not_member');
  end if;

  if my_role = 'member' then
    delete from memberships where community_id = p_community and user_id = caller;
    return jsonb_build_object('ok', true, 'deleted_community', false);
  end if;

  -- Leader: alone → the community dies with them; otherwise hand over first.
  select count(*) into member_count from memberships where community_id = p_community;
  if member_count = 1 then
    delete from communities where id = p_community;
    return jsonb_build_object('ok', true, 'deleted_community', true);
  end if;

  return jsonb_build_object('ok', false, 'reason', 'transfer_first');
end $$;

revoke all on function public.transfer_leadership(uuid, uuid, boolean) from public, anon;
revoke all on function public.leave_community(uuid) from public, anon;
grant execute on function public.transfer_leadership(uuid, uuid, boolean) to authenticated;
grant execute on function public.leave_community(uuid) to authenticated;

-- ===== Migration 003: super admin oversight (kept in sync — see migrations/003_super_admin.sql) =====
-- ============================================================================
-- Migration 003 — super admin oversight, and one leader at most.
-- Paste into the Supabase SQL editor and Run. Idempotent, safe to re-run.
--
-- The problem this fixes: a super admin would create a community, hand
-- leadership to someone else, and the community would disappear from their own
-- app on the next refresh. communities_read already allowed the wider read, but
-- every other table still required membership, so the community was visible in
-- name only — no members, no map, no board.
-- ============================================================================

-- Who is a super admin, by user id rather than by email. SECURITY DEFINER
-- because auth.users is not readable by the authenticated role.
create or replace function public.is_super(u uuid) returns boolean
language sql security definer stable set search_path = public, auth as $$
  select exists (
    select 1
    from app_admins a
    join auth.users usr on lower(usr.email) = lower(a.email)
    where usr.id = u
  );
$$;

revoke all on function public.is_super(uuid) from public, anon;
grant execute on function public.is_super(uuid) to authenticated;

-- Surface it on the roster view so the UI can badge "super lead" on anyone,
-- not just on the person currently looking.
create or replace view public.community_members
with (security_invoker = true) as
select m.community_id, m.user_id, m.role, m.joined_at,
       p.display_name, p.avatar_url, p.emoji, p.status, p.lat, p.lng,
       p.area_label, p.away_until,
       public.is_super(m.user_id) as is_super
from public.memberships m
join public.profiles p on p.id = m.user_id;

grant select on public.community_members to authenticated;

-- ---------------------------------------------------------------- oversight --
-- Each of these adds is_app_admin() alongside the existing membership test, so
-- nothing a normal member could see changes.

drop policy if exists memberships_read on public.memberships;
create policy memberships_read on public.memberships for select to authenticated
  using (public.is_member(community_id) or public.is_app_admin());

drop policy if exists memberships_update_leader on public.memberships;
create policy memberships_update_leader on public.memberships for update to authenticated
  using (public.is_leader(community_id) or public.is_app_admin())
  with check (public.is_leader(community_id) or public.is_app_admin());

drop policy if exists memberships_delete on public.memberships;
create policy memberships_delete on public.memberships for delete to authenticated
  using (user_id = auth.uid() or public.is_leader(community_id) or public.is_app_admin());

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_community(id) or public.is_app_admin());

drop policy if exists communities_update_leader on public.communities;
create policy communities_update_leader on public.communities for update to authenticated
  using (public.is_leader(id) or public.is_app_admin())
  with check (public.is_leader(id) or public.is_app_admin());

drop policy if exists invites_leader_all on public.invites;
create policy invites_leader_all on public.invites for all to authenticated
  using (public.is_leader(community_id) or public.is_app_admin())
  with check (
    (public.is_leader(community_id) or public.is_app_admin())
    and created_by = auth.uid()
  );

-- The board, so a super admin opening /c/<slug> sees plans rather than an error.
drop policy if exists events_read on public.events;
create policy events_read on public.events for select to authenticated
  using (public.is_member(community_id) or public.is_app_admin());

drop policy if exists events_delete on public.events;
create policy events_delete on public.events for delete to authenticated
  using (author_id = auth.uid() or public.is_leader(community_id) or public.is_app_admin());

drop policy if exists votes_read on public.event_votes;
create policy votes_read on public.event_votes for select to authenticated
  using (public.is_member(public.event_community(event_id)) or public.is_app_admin());

drop policy if exists rsvps_read on public.event_rsvps;
create policy rsvps_read on public.event_rsvps for select to authenticated
  using (public.is_member(public.event_community(event_id)) or public.is_app_admin());

-- ------------------------------------------------------------ one leader ----
-- transfer_leadership() already demotes the outgoing leader in the same
-- transaction, but nothing stopped a direct UPDATE creating a second one. A
-- partial unique index makes "at most one leader, or none at all" a fact about
-- the data rather than a promise made by one function.
--
-- Demote duplicates first, keeping whoever held it longest, or the index cannot
-- be created on existing data.
update public.memberships m
   set role = 'member'
 where m.role = 'leader'
   and exists (
     select 1 from public.memberships other
     where other.community_id = m.community_id
       and other.role = 'leader'
       and (other.joined_at, other.user_id) < (m.joined_at, m.user_id)
   );

create unique index if not exists one_leader_per_community
  on public.memberships (community_id)
  where role = 'leader';

-- ===== Migration 004: rebuild events_with_author (kept in sync — see migrations/004_events_view.sql) =====
-- ============================================================================
-- Migration 004 — rebuild events_with_author.
-- Paste into the Supabase SQL editor and Run. Idempotent, safe to re-run.
--
-- The view was created in the base schema with `select e.*`, and Postgres
-- freezes that column list at creation time. Migration 001 then added venue,
-- link, pay_link, photos_link and edited_at to public.events without recreating
-- the view, so the view has silently lacked those five columns ever since —
-- every extras chip on a plan card was invisible, and editing a plan loaded
-- them as undefined and wrote null back over whatever was stored.
--
-- The app no longer depends on this view, but anything else that does should
-- see the whole row.
-- ============================================================================

drop view if exists public.events_with_author;

create view public.events_with_author
with (security_invoker = true) as
select e.*,
       p.display_name as author_name,
       p.avatar_url   as author_avatar
from public.events e
left join public.profiles p on p.id = e.author_id;

grant select on public.events_with_author to authenticated;

-- ===== Migration 005: one links list per plan (kept in sync — see migrations/005_event_links.sql) =====
-- ============================================================================
-- Migration 005 — one links list per plan.
-- Paste into the Supabase SQL editor and Run. Idempotent, safe to re-run.
--
-- Replaces "a column per kind of link" with a single JSONB array of
-- {kind, url}. The point is that the next kind of link somebody wants costs an
-- entry in a table in the app, not another migration and another five places
-- to plumb it through.
--
-- The old columns are kept, not dropped: they are the fallback for a client
-- running before this migration lands, and they make rolling back free. Nothing
-- writes to link/pay_link/photos_link as the source of truth any more.
--
-- venue deliberately stays a place NAME. The journey preview builds directions
-- from the viewer's own pin to a search string, so a pasted maps URL cannot be
-- routed to — turning the place into a link would quietly cost the inline route
-- and one-tap directions. A maps URL can live in links as kind 'place'.
-- ============================================================================

alter table public.events
  add column if not exists links jsonb not null default '[]'::jsonb;

-- Backfill from the three legacy columns, once, for rows that have nothing yet.
-- The kind for `link` is guessed from the host here the same way the app guesses
-- it on paste; anything unrecognised becomes 'other', which renders as a plain
-- link rather than pretending to be something it is not.
update public.events e
   set links = (
     select coalesce(jsonb_agg(entry order by ord), '[]'::jsonb)
     from (
       select 1 as ord, jsonb_build_object(
         'kind',
         case
           when e.link ~* '^https?://([a-z0-9-]+\.)*(youtube\.com|youtu\.be)' then 'video'
           when e.link ~* '^https?://([a-z0-9-]+\.)*(spotify\.com|soundcloud\.com)' then 'music'
           when e.link ~* '^https?://([a-z0-9-]+\.)*(chat\.whatsapp\.com|wa\.me)' then 'chat'
           when e.link ~* '^https?://([a-z0-9-]+\.)*(drive\.google\.com|photos\.app\.goo\.gl)' then 'photos'
           when e.link ~* '^https?://([a-z0-9-]+\.)*(maps\.google\.com|maps\.app\.goo\.gl)' then 'place'
           when e.link ~* '^https?://([a-z0-9-]+\.)*(bookmyshow\.com|district\.in|insider\.in|eventbrite\.)' then 'ticket'
           else 'other'
         end,
         'url', e.link
       ) as entry
       where e.link is not null and e.link <> ''
       union all
       select 2, jsonb_build_object('kind', 'pay', 'url', e.pay_link)
       where e.pay_link is not null and e.pay_link <> ''
       union all
       select 3, jsonb_build_object('kind', 'photos', 'url', e.photos_link)
       where e.photos_link is not null and e.photos_link <> ''
     ) rows
   )
 where e.links = '[]'::jsonb
   and (coalesce(e.link, '') <> '' or coalesce(e.pay_link, '') <> '' or coalesce(e.photos_link, '') <> '');

-- events_with_author froze its column list when it was created, which is how the
-- extras went missing for weeks. Rebuild it so anything still reading the view
-- sees links too.
drop view if exists public.events_with_author;

create view public.events_with_author
with (security_invoker = true) as
select e.*,
       p.display_name as author_name,
       p.avatar_url   as author_avatar
from public.events e
left join public.profiles p on p.id = e.author_id;

grant select on public.events_with_author to authenticated;

-- ===== Migration 006: attached items on a plan (kept in sync — see migrations/006_plan_items.sql) =====
-- ============================================================================
-- Migration 006 — attached items on a plan.
-- Paste into the Supabase SQL editor and Run. Idempotent, safe to re-run.
--
-- A plan carries a list of up to ten attached things: a place (a pin, not a
-- name), tickets, a bill split, a video, a playlist, photos, a group chat. One
-- JSONB column rather than a column per kind, so the next kind anyone wants is
-- an entry in lib/items.ts rather than another migration.
--
-- Shape: [{ id, kind, url? , lat?, lng?, label?, by? }]
--   kind  one of place | ticket | pay | video | music | photos | chat
--   by    the user who attached it — they, the plan's author and a leader may
--         remove it, which is enforced in the app, not here
--
-- The old columns (venue, link, pay_link, photos_link, links) are kept: they are
-- the fallback for a client running before this lands, and they make rolling
-- back free. Nothing reads them as the source of truth any more.
-- ============================================================================

alter table public.events
  add column if not exists items jsonb not null default '[]'::jsonb;

-- Ten is a product rule, but a bad client or a stray script should not be able
-- to break the one-row bubble layout, so it is a fact about the data too.
alter table public.events drop constraint if exists events_items_max;
alter table public.events
  add constraint events_items_max check (jsonb_array_length(items) <= 10);

-- Backfill, once, for plans that have nothing attached yet.
--   * a typed venue becomes a place with a name and no pin — those still open,
--     with the journey falling back to a map search for the name
--   * each entry in `links` keeps its kind where it is one of ours, and becomes
--     'ticket' otherwise, which is the kind that simply opens the link
update public.events e
   set items = (
     select coalesce(jsonb_agg(entry order by ord), '[]'::jsonb)
     from (
       select 0 as ord, jsonb_build_object(
         'id', substr(md5(e.id::text || 'venue'), 1, 8),
         'kind', 'place',
         'label', e.venue
       ) as entry
       where coalesce(e.venue, '') <> ''

       union all

       select 1 + row_number() over () as ord, jsonb_build_object(
         'id', substr(md5(e.id::text || (l->>'url')), 1, 8),
         'kind', case
           when l->>'kind' in ('ticket','pay','video','music','photos','chat') then l->>'kind'
           else 'ticket'
         end,
         'url', l->>'url'
       )
       from jsonb_array_elements(coalesce(e.links, '[]'::jsonb)) as l
       where coalesce(l->>'url', '') <> ''
     ) rows
   )
 where e.items = '[]'::jsonb
   and (coalesce(e.venue, '') <> '' or jsonb_array_length(coalesce(e.links, '[]'::jsonb)) > 0);

-- Trim anything the backfill pushed over the limit, so the constraint holds on
-- existing data.
update public.events
   set items = (
     select coalesce(jsonb_agg(entry), '[]'::jsonb)
     from (select entry from jsonb_array_elements(items) entry limit 10) kept
   )
 where jsonb_array_length(items) > 10;

-- The view froze its column list when it was created, which is how the extras
-- went missing for weeks. Rebuild it so anything still reading it sees items.
drop view if exists public.events_with_author;

create view public.events_with_author
with (security_invoker = true) as
select e.*,
       p.display_name as author_name,
       p.avatar_url   as author_avatar
from public.events e
left join public.profiles p on p.id = e.author_id;

grant select on public.events_with_author to authenticated;

-- ============================================================================
-- Migration 007 — one notes pad per person.
--
-- A single free-text pad per account. "One per account" is the PRIMARY KEY on
-- user_id, not a rule the app remembers to follow.
--
-- This is the most private table here, and the only one with no shared read at
-- all. Every other table lets people who share a community see each other's
-- rows — profiles_read hands your whole profile row to anyone in your
-- communities, which is exactly why the pad is not a column on profiles. The
-- policy below is self-only and deliberately has no super-admin exception: a
-- super lead can see every community and every plan, and still cannot read one
-- line of this.
-- ============================================================================

create table if not exists public.notes (
  user_id    uuid primary key references auth.users on delete cascade,
  body       text not null default '',
  updated_at timestamptz not null default now()
);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'notes_body_len') then
    alter table public.notes
      add constraint notes_body_len check (char_length(body) <= 4000);
  end if;
end $$;

alter table public.notes enable row level security;

drop policy if exists notes_own_all on public.notes;
create policy notes_own_all on public.notes for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

revoke all on public.notes from anon;

-- ============================================================================
-- Migration 008 — one live chat per community, and the read marker for it.
--
-- RLS copied straight from `events`: any member reads and posts, an author or
-- a leader (or super admin) can remove a message. Realtime is added so the
-- chat sheet sees a new message the moment it lands, not on next reload —
-- the first table in this app that streams.
-- ============================================================================

create table if not exists public.messages (
  id           uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities on delete cascade,
  author_id    uuid references auth.users on delete set null,
  body         text not null check (char_length(body) between 1 and 500),
  created_at   timestamptz not null default now()
);

create index if not exists idx_messages_community on public.messages (community_id, created_at desc);

alter table public.messages enable row level security;
grant select, insert, delete on public.messages to authenticated;

drop policy if exists messages_read on public.messages;
create policy messages_read on public.messages for select to authenticated
  using (public.is_member(community_id) or public.is_app_admin());

drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
  with check (public.is_member(community_id) and author_id = auth.uid());

drop policy if exists messages_delete on public.messages;
create policy messages_delete on public.messages for delete to authenticated
  using (author_id = auth.uid() or public.is_leader(community_id) or public.is_app_admin());

create or replace view public.messages_with_author
with (security_invoker = true) as
select m.*, p.display_name as author_name, p.avatar_url as author_avatar
from public.messages m
left join public.profiles p on p.id = m.author_id;

grant select on public.messages_with_author to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;

alter table public.profiles
  add column if not exists notifications_seen_at timestamptz not null default now();

-- ============================================================================
-- Migration 009 — the onboarding-deck flag.
--
-- Nullable on purpose: null means "hasn't finished the first-login card deck
-- yet". No separate table, no localStorage — the profile row is already the
-- first-login signal AppShell uses.
-- ============================================================================

alter table public.profiles
  add column if not exists onboarded_at timestamptz;
-- ============================================================================
-- Migration 010 — the timestamps the notification bell needs to see leader
-- changes, community-settings edits, and profile updates, plus a view for
-- RSVPs joined with which plan and community they belong to.
-- Paste into the Supabase SQL editor and Run. Idempotent, safe to re-run.
--
-- `profiles.updated_at` already auto-touches on every update (migration 001's
-- trg_profiles_touch), so "someone changed their status/emoji/pin" needs
-- nothing new — it's exposed on community_members below. Leadership and
-- community settings had no such timestamp at all until now.
-- ============================================================================

alter table public.communities
  add column if not exists updated_at timestamptz not null default now();

drop trigger if exists trg_communities_touch on public.communities;
create trigger trg_communities_touch before update on public.communities
for each row execute function public.touch_updated_at();

alter table public.memberships
  add column if not exists role_changed_at timestamptz not null default now();

-- Only the leader handoff should count, not every column change on a
-- membership row (a re-run of this migration, for instance).
create or replace function public.touch_role_changed_at() returns trigger
language plpgsql as $$
begin
  if old.role is distinct from new.role then
    new.role_changed_at := now();
  end if;
  return new;
end $$;

drop trigger if exists trg_memberships_role_touch on public.memberships;
create trigger trg_memberships_role_touch before update on public.memberships
for each row execute function public.touch_role_changed_at();

-- Adds role_changed_at and the profile's own updated_at to the roster view —
-- an ADD, not a redefinition of any existing column, so create-or-replace is
-- enough (Postgres allows appending columns to a view, but ONLY at the very
-- end of the select list — both new columns have to go after is_super, not
-- interleaved with the columns already there, or Postgres reads it as trying
-- to rename an existing column instead of adding a new one).
create or replace view public.community_members
with (security_invoker = true) as
select m.community_id, m.user_id, m.role, m.joined_at,
       p.display_name, p.avatar_url, p.emoji, p.status, p.lat, p.lng,
       p.area_label, p.away_until,
       public.is_super(m.user_id) as is_super,
       m.role_changed_at, p.updated_at as profile_updated_at
from public.memberships m
join public.profiles p on p.id = m.user_id;

grant select on public.community_members to authenticated;

-- RSVPs on their own don't carry which community (or even which plan title)
-- they belong to — the bell needs both to filter by community and to show
-- something readable.
create or replace view public.event_rsvps_with_context
with (security_invoker = true) as
select r.event_id, r.user_id, r.ghosted, r.created_at,
       p.display_name, p.avatar_url,
       e.community_id, e.title as event_title
from public.event_rsvps r
join public.events e on e.id = r.event_id
left join public.profiles p on p.id = r.user_id;

grant select on public.event_rsvps_with_context to authenticated;

-- A removed chat message wasn't disappearing for anyone. Realtime evaluates a
-- DELETE's `filter` (community_id=eq...) against the OLD row it gets from
-- Postgres's replication stream — and by default a table only ships its
-- primary key columns (here, just `id`) on delete, not `community_id`. The
-- filter had nothing to match against, so the event never reached a single
-- subscriber, including the person who clicked remove. FULL replica identity
-- puts the whole old row on the wire, so the filter can actually see it.
alter table public.messages replica identity full;

