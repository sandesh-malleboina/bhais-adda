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
