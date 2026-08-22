-- ============================================================================
-- Migration 002 — super admin oversight, and one leader at most.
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
