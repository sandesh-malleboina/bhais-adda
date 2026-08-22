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
