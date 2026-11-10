-- VoyageHub v2 · migration 9: connection and time limits for the backend's database login.
-- Written 2026-11-09 as a reviewed file only. NOT applied to any Supabase project yet.
--
-- Role-level settings are applied by Postgres when api_server logs in (also through the
-- session pooler), and they stay in force after `set local role authenticated`, so they
-- cover both as_server() and as_user() in backend/app/db.py.
--
-- CONNECTION LIMIT 25. What the dev project has (checked 2026-11-09): max_connections = 60,
-- 3 kept for superusers, so 57 are usable; Supabase's own services (Auth, PostgREST, Storage,
-- admin tools) and the import jobs need roughly 25 of those. What api_server needs:
--     production   2 Cloud Run instances x pool max 5 ......... 10
--     local dev    one backend with its own pool ................ up to 5
--     smoke tests  a pool of up to 3 ............................. up to 3
--     steady total ................................................ 18
-- 25 keeps ~7 spare for the moments of a deploy, when an old and a new revision overlap
-- (idle pool connections are dropped after 2 minutes, so the overlap is short), and still
-- leaves ~30 connections for everything else, so a runaway backend cannot starve Auth or the
-- import jobs. If the pooler's "Pool Size" (Database settings in the dashboard) is lower than
-- 25, THAT is the real cap in session mode: raise it to at least 25, or lower POOL_MAX_SIZE.
alter role api_server connection limit 25;

-- No single statement may run longer than 15 seconds (a stuck query must not hold a connection).
alter role api_server set statement_timeout = '15s';

-- A transaction left open and idle for 30 seconds is closed. Backend rule: never keep a
-- transaction open while waiting for an outside service (AI, weather, exchange rates).
alter role api_server set idle_in_transaction_session_timeout = '30s';
