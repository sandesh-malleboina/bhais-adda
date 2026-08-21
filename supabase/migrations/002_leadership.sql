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
