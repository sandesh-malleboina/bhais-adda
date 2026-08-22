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
