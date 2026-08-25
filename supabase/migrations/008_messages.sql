-- ============================================================================
-- Migration 008 — one live chat per community, and the read marker for it.
-- Paste into the Supabase SQL editor and Run. Idempotent, safe to re-run.
--
-- RLS is copied straight from `events`: any member reads and posts, an author
-- or a leader (or super admin) can remove a message. Same boundary, same
-- shape, nothing new to reason about.
--
-- The one genuinely new thing here is Realtime: this is the first table in the
-- app that streams. `supabase_realtime` is the publication Supabase's client
-- subscribes to by default — without adding the table to it, `messages` would
-- insert and read just fine, but the chat sheet would only see anything new on
-- its own next reload, not the moment it happens for everyone else.
--
-- `notifications_seen_at` rides along here because the in-app bell counts
-- messages (and plans) created after it — the two are one feature, not two.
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

-- A view rather than selecting profiles client-side a second time — same
-- shape as event_rsvps_with_profile, one join instead of an N+1 in the chat.
create or replace view public.messages_with_author
with (security_invoker = true) as
select m.*, p.display_name as author_name, p.avatar_url as author_avatar
from public.messages m
left join public.profiles p on p.id = m.author_id;

grant select on public.messages_with_author to authenticated;

-- Stream inserts to every open chat sheet. Safe to re-run: Postgres errors on
-- adding a table already in the publication, so this only adds it once.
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
