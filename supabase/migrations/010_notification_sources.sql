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
