-- ============================================================================
-- Migration 009 — the onboarding-deck flag.
-- Paste into the Supabase SQL editor and Run. Idempotent, safe to re-run.
--
-- `onboarded_at` is nullable on purpose: null means "hasn't finished the
-- first-login card deck yet". The row already existing (a profile was saved)
-- is what puts someone in `AppShell` in the first place, so this one column
-- is the whole flag — no separate table, no localStorage.
-- ============================================================================

alter table public.profiles
  add column if not exists onboarded_at timestamptz;
