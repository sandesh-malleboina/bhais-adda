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
