-- ============================================================================
-- Migration 007 — one notes pad per person.
-- Paste into the Supabase SQL editor and Run. Idempotent, safe to re-run.
--
-- A single free-text pad per account: bring the speaker, ask Rohit about the
-- cab, send the split, that place in Coorg for December. One row per person, so
-- the whole feature costs the database one small row per member and nothing at
-- all for anybody who never opens it.
--
-- "One per account" is the PRIMARY KEY on user_id, not a rule the app remembers
-- to follow. There is no way to end up with two.
--
-- This is the most private table in the app, and the only one with no shared
-- read at all. Every other table lets people who share a community see each
-- other's rows; profiles_read in particular hands your whole profile row to
-- anyone in your communities, which is exactly why the pad is NOT a column on
-- profiles. Here the policy is self-only, and deliberately has no super-admin
-- exception: a super lead can see every community and every plan, and still
-- cannot read one line of this.
-- ============================================================================

create table if not exists public.notes (
  user_id    uuid primary key references auth.users on delete cascade,
  body       text not null default '',
  updated_at timestamptz not null default now()
);

-- Added separately so the migration still applies the cap if the table was
-- created by an earlier run. 4000 characters is roughly two screens of typing —
-- long enough that nobody hits it writing reminders, short enough that the table
-- stays trivial at any membership we could reach on a free tier.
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

-- Explicit, though RLS would already stop it: an unauthenticated request has no
-- business reaching this table at all, so it does not get the grant either.
revoke all on public.notes from anon;
