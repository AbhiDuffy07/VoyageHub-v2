# VoyageHub v2 — project rules for Claude Code

## What this is
VoyageHub is a travel itinerary app: AI-generated day-by-day plans, destinations and attractions, saved trips, favourites and budgets. It **links out** to booking sites; it is **not** a booking app. Android first, iOS later, website later.
This repo is a fresh rebuild. The old app (`AbhiDuffy07/VoyageHub`, local copy `C:\Projects\AI_Travel_Pro\VoyageHub_fresh`) is a **read-only reference** for features and data. Never copy its code patterns blindly; its audit lists what went wrong.

Owner: Abhay (learning while building). Explain changes in simple words, and give the reason for each step.

## Repo layout
- `mobile/` — React Native Community CLI app (TypeScript)
- `backend/` — FastAPI service (Python)
- `docs/` — decisions, design system, API notes, audit lessons
- `web/` — website (later)
- `voyagehub-catalogue` — a **separate public repo** for the catalogue pipeline (created in session B1; see `docs/architecture/catalogue-pipeline.md`). It publishes static JSON to Cloudflare Pages.

## Approved stack (do not change without the owner's approval)
- Mobile: React Native CLI, TypeScript (strict), React Navigation, Redux Toolkit + RTK Query, own design system (tokens + shared components), Tabler icons (`@tabler/icons-react-native`, MIT).
- Auth + data: Supabase (Postgres, Auth with email OTP + native Google sign-in via `signInWithIdToken`, Storage).
- Catalogue delivery (approved 2026-11-10): static JSON files on Cloudflare Pages, built by the pipeline; photos hotlinked from Wikimedia Commons. Neon free only if the pipeline's working data outgrows Supabase (~250 MB). No R2.
- Backend: FastAPI + Pydantic. AI through one provider-agnostic module (Groq primary, Gemini and other free models as fallbacks).
- Tests: Jest + React Native Testing Library (mobile), pytest (backend), Maestro (end-to-end).
- Hosting (deploy stage only): Google Cloud Run free tier for the backend, Cloudflare for the website. Cloudflare Pages also serves the catalogue files (set up in session B13, not at deploy).

## How we work
1. Plan first. For anything bigger than a small fix, write a short plan and wait for approval.
2. Work on a branch, never directly on `main`. Keep changes small; one feature or fix per branch.
3. Write or update tests with every change. Before saying "done", run lint, type-check and tests, and report the real output.
4. Reproduce a bug and find its root cause before fixing it.
5. Never claim something works without running it. Say clearly what was verified and what wasn't.

## Hard rules — always ask the owner first
- Installing, removing or upgrading any dependency.
- Any Supabase change: schema, data, RLS, auth settings. Schema changes only as migration files in the repo, reviewed before they are applied.
- Any deployment, or any change to cloud settings or billing.
- `git push`. Never force-push, never rewrite history, never `reset --hard`.
- Never read, print or commit secrets (`.env`, keys, tokens). Use `.env.example` with variable **names** only.
- App data API keys (LLMs, flights, images) live only in backend environment variables, never in the mobile app.

## Design system rules (mobile)
- No hard-coded colours, font sizes, spacing or radii in screens. Use theme tokens only (lint enforces it).
- Build shared components (Button, Card, Header, Screen, Skeleton, EmptyState, etc.) before screens, and reuse them.
- Respect safe areas and edge-to-edge Android; no fixed top padding.
- Icons come from Tabler (outline; filled only for state), not emoji. No second icon family.
- One brand and one logo in every theme. Light and dark only change colour tokens.

## Data and money rules
- Store money as an integer in minor units (paise/cents) **plus** an ISO currency code. Store the amount and currency the user actually typed.
- Currency conversion happens on the backend with dated rates, never with hard-coded rates in the app.
- Use one definition of "per day" and "per person" everywhere.
- Every table has RLS. Every **user-owned** table has `user_id` uuid NOT NULL with a foreign key to `auth.users`; shared trip rows (activities, expenses, packing items…) use `created_by` + trip membership. Until migration 13 (the catalogue lock-down, B15) is applied, catalogue tables are public read-only. After it, the catalogue is published as static files on Cloudflare Pages and the catalogue tables are private to the pipeline (owner-approved 2026-11-10; see `docs/architecture/database.md` section 9).
- No fake data shown as real: no invented reviews, prices or map pins. If data is missing, say so in the UI.

## Backend rules
- Validate every request and response with Pydantic models.
- Verify the Supabase JWT on every user endpoint; rate-limit per user.
- Set timeouts on every outbound call (AI, data APIs). No blocking sleeps.
- Never return raw exception text to clients; log it server-side.
- AI output must be structured JSON that matches a schema and is validated before saving or returning.
- Cache keys must include every input that changes the result.

## Environment
Windows 11, PowerShell, VS Code. Android emulator: `Medium_Phone_API_36.1`. Python 3.11, Node 22.
Commands to run, build and test (mobile verified 2026-11-08; backend added once scaffolded):

**Mobile** (run in `mobile/`; React Native 0.88.1, JDK 17):
- First time on a fresh clone: `npm ci`, then copy `env.example.json` to `env.json` (gitignored) and fill in the values. Without `env.json`, Metro fails with "Unable to resolve ../env.json".
- `npm start` — Metro bundler. `npm run android` — build, install and open on the running emulator.
- `npm run lint` · `npm run typecheck` · `npm test` — run all three before saying "done".
- `npm run tokens` — regenerate `src/theme/tokens.generated.ts` and Android `colors.xml` after editing the `docs/DESIGN.md` front matter; `npm run tokens -- --check` fails if they are out of date. Never edit the generated files by hand.
- If `npm run android` says `gradlew.bat` is not recognized (some sandboxed shells set `NoDefaultCurrentDirectoryInExePath`): `cd android; ./gradlew app:installDebug`, then open the app on the emulator.

**Backend** (run in `backend/`; Python 3.11, virtual environment in `backend/.venv`, gitignored):
- First time: `python -m venv .venv`, then `.venv\Scripts\python -m pip install -r requirements.txt`.
- `.venv\Scripts\python -m uvicorn app.main:app --reload` — run the API (`GET /v1/health`).
- `.venv\Scripts\python -m ruff check .` · `.venv\Scripts\python -m ruff format --check .` · `.venv\Scripts\python -m pytest` — run all three before saying "done".
- Database (needs `ADMIN_DATABASE_URL` in `backend/.env`; it used to be `DATABASE_URL`): `python -m scripts.db_preflight <ref>` (read-only look) · `python -m scripts.db_apply <ref>` (dry run; `--apply` writes, `--apply --single-transaction` for an empty project) · `python -m scripts.db_rls_test <ref>` (always rolled back; `--rehearse` also tries pending migrations inside that rollback first). Applied migration files are frozen: change them only with a new migration.
- `python -m scripts.set_api_password <ref>`: owner runs it, never Claude. Makes a random password for the `api_server` role and writes `API_DATABASE_URL`. `RUN_DB_SMOKE=1 python -m pytest tests/test_smoke_db.py` runs the real-login smoke tests (read-only).
- `requirements.txt` has exact pins. New versions must be at least 14 days old; add dependencies only with the owner's approval.

## Tools and skills — which one for which job
Use these when the job matches. Items marked (Stage 10) are installed then, project-scoped and pinned; if one is not installed yet, say so instead of improvising.

**Workflow (Superpowers — global):** brainstorming and writing-plans before features; executing-plans or subagent-driven-development to build; test-driven-development for all logic; systematic-debugging for any bug; verification-before-completion before saying "done"; requesting-code-review before merging; using-git-worktrees and finishing-a-development-branch for branches.

**Ponytail (plugin, trial):** write the least code that fully solves the task; risky logic still gets tests. If Ponytail and Superpowers' TDD disagree, TDD wins and you tell the owner.

**Stack knowledge (ECC — selected, Stage 10):**
- Mobile: typescript-patterns, react-performance, react-testing, accessibility, plus Vercel react-native-skills.
- Backend: fastapi-patterns, python-patterns, python-testing, api-design, error-handling, cost-aware-llm-pipeline.
- Database: postgres-patterns, database-migrations.
- Shipping: git-workflow, docker-patterns, deployment-patterns.
- Reviewer agents: typescript-reviewer, react-reviewer, fastapi-reviewer, python-reviewer, database-reviewer, security-reviewer, silent-failure-hunter, react-build-resolver.
- Security: ecc-security-review (global) for any auth, input, secrets, API or data code.
- Note: ECC's react-native-patterns assumes Expo Router + TanStack. Don't use it; our stack is RN CLI + React Navigation + RTK Query.

**Design (Stage 10):** Impeccable is THE design skill for app screens, critiques, polish and DESIGN.md. Emil Kowalski skills: animate-expo (React Native animation), break-ui (worst-case data), review-animations, emil-design-eng. Use taste-skill only for the website. All designs must follow `docs/DESIGN.md` once it exists. When writing or revising DESIGN.md, use 2–3 examples from awesome-design-md (pinned at `C:\Projects\AI_Travel_Pro\_claude-sources\designmd\design-md\<brand>\DESIGN.md`, e.g. airbnb, uber, oura) as format and quality references only. Never copy another brand's colours, fonts or logo.

**Testing:** Jest/RNTL and pytest for code; Maestro for Android flows; Playwright MCP only for the website and web pages. Every Playwright call needs approval; check the URL.

**Code intelligence (Stage 10):** typescript-lsp and pyright-lsp plugins; claude-md-management to keep this file current.

**Codebase map:** Graphify CLI only, with output outside this repo. Never run `graphify install`, `graphify claude install` or `graphify hook install`.

**Not used in this project (don't install):** claude-mem, full ECC (hooks, commands, other skills), addyosmani/agent-skills, security-guidance, pr-review-toolkit, Figma MCP (free plan too limited), FreeLLMAPI, OmniRoute.

**App runtime AI (not Claude Code):** Groq primary, Gemini and OpenRouter as fallbacks, keys only in backend env vars. Claude Code itself always uses the owner's Claude Pro login; never add Anthropic API keys or billing.
