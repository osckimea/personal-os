# Personal OS

AI-powered personal productivity and life-management web application. It keeps a complete picture of your responsibilities in the background and prepares a manageable, editable daily plan in the foreground.

> **Status:** All planned phases (0–6) implemented and verified. See [docs/DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md).

## Stack

- **Framework:** Next.js 16 (App Router, Cache Components, `proxy.ts`) · React 19 · TypeScript
- **UI:** Tailwind CSS 4 · shadcn/ui · `next-themes` (light / dark / system)
- **Database & Auth:** Supabase PostgreSQL (Row Level Security + ownership-safe composite FKs) · Supabase Auth
- **AI:** `@google/genai` (`gemini-3.8-flash`) behind a replaceable `AIProvider` interface + Zod validation
- **Calendar & Reminders:** Local calendar + Google Calendar read-only OAuth sync · Server-side cron & Supabase Edge Function
- **Testing:** Vitest (unit + live Supabase RLS/RPC tests) · Playwright (desktop + mobile E2E)

## Features

- **Today Dashboard (`/today`):** Greeting & date in your timezone, quick capture bar, auto-generated editable daily plan (fixed + flexible scheduling, capacity buffer bar, conflict warnings, confirm/regenerate with overwrite protection), yesterday's unfinished carry-forward review, proactive neglected-responsibility insights, and AI Daily Briefing.
- **Universal Inbox (`/inbox` & `Ctrl+K`):** Frictionless capture preserving original input immutably, manual + Gemini AI categorization (multi-item extraction & clarifying questions), and atomic conversion to Tasks or Notes/Ideas.
- **Tasks & Projects (`/tasks`):** Full CRUD, categories, priorities, deadlines, durations, flexible/fixed scheduling, inline subtasks + AI breakdown, deferral tracking, recurring tasks (daily/weekly/monthly with DST & month-end handling), soft-delete with undo, and append-only `task_history`.
- **Calendar & Reminders (`/calendar` & header bell):** Day/Week views, local Event CRUD, conflict detection, free-time slot detection, Google Calendar read-only OAuth pull sync, and duplicate-proof server-side reminders (overdue detection, snooze, dismiss).
- **Goals, Habits & Weekly Review (`/goals`):** Long-term goals & milestone progress bars, habits with 7-day check-in grid & streak/30-day stats, live 7-day weekly review metrics, and reflection capture into Knowledge.
- **Knowledge & Universal Search (`/knowledge` & `Ctrl+K`):** Notes, Ideas, and Reference library + RLS-scoped universal search across all modules.
- **Global AI Assistant (header drawer):** Persistent `ai_messages` history and approval-gated cross-module actions (`create_task`, `reschedule_task`, `complete_task`, `defer_task`, `capture_inbox`, `create_note`, `create_reminder`, `create_goal`, `create_event`).

## Project Layout

```
docs/                   PRD, user flows, database schema, AI planning spec, dev plan
.agents/rules/          Project rules for coding agents
src/
  app/(auth)/           Public routes: /login, /signup
  app/(app)/            Protected routes: /today, /inbox, /tasks, /calendar, /goals, /knowledge, /settings
  app/api/              /api/search, /api/cron/reminders, /api/integrations/google-calendar/*
  components/           Shared UI (ui/ = shadcn, layout/ = sidebar, mobile nav, command menu)
  features/<module>/    Feature UI, Server Actions, and Zod schemas
  services/             Server-side data access layer (the only layer querying Supabase)
  lib/ai/               Replaceable AIProvider, GeminiProvider, Zod schemas, mock test provider
  lib/planning/         Pure deterministic planning engine, slot calculator, ranking, insights
  lib/google/           Google Calendar OAuth & pull sync
  lib/supabase/         Browser/server/admin clients & session-refresh proxy helper
  types/database.ts     Generated from live Supabase schema (`npm run db:types`)
supabase/migrations/    SQL migrations (0001–0008: schema, RLS, triggers, atomic RPCs)
supabase/functions/     Deno Edge Function (`process-reminders`)
tests/unit, tests/db, tests/e2e
```

## Installation & Local Setup

### 1. Install dependencies

```bash
npm install
npx playwright install chromium   # only needed to run browser E2E tests
```

### 2. Environment variables

Copy `.env.example` to `.env.local` (never commit `.env.local`):

| Variable | Required | Scope | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes | Public | Supabase publishable/anon key (data protected by RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | For tests / cron / OAuth | Server-only | Used only by RLS/E2E test setup, `/api/cron/reminders`, and server-only `integration_secrets` |
| `GEMINI_API_KEY` | For AI features | Server-only | Google AI Studio API key (`gemini-3.8-flash`) |
| `GEMINI_MODEL` | Optional | Server-only | Override default model (`gemini-3.8-flash`) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Optional | Server-only | Google Cloud OAuth 2.0 credentials for Google Calendar pull sync |
| `CRON_SECRET` | Optional | Server-only | Bearer token protecting `POST /api/cron/reminders` |
| `NEXT_PUBLIC_SITE_URL` | Production | Public | Canonical URL for auth email links & Google OAuth redirect URI |

### 3. Database setup (Supabase)

In Supabase Dashboard → **Authentication → URL Configuration**, set Site URL to `http://localhost:3000` and add `http://localhost:3000/auth/confirm` to Redirect URLs.

Then push all migrations and regenerate types:

```bash
npx supabase login
npm run db:link -- --project-ref <your-project-ref>
npm run db:push
npm run db:types
```

### 4. AI configuration

Add `GEMINI_API_KEY` to `.env.local`. All Gemini calls run server-side via `@google/genai` (`store: false`) with Zod-validated JSON outputs. Without a key, AI buttons display a clear configuration notice while the rest of the app works normally.

### 5. Google Calendar & Server-Side Reminders

- **Google Calendar OAuth:** Create an OAuth 2.0 Web Client in Google Cloud Console, enable the Google Calendar API, and add `<site-url>/api/integrations/google-calendar/callback` as an Authorized Redirect URI. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Tokens are stored exclusively in `public.integration_secrets` (zero client access).
- **Scheduled Reminders:** `vercel.json` schedules `POST /api/cron/reminders` every 15 minutes (set `CRON_SECRET` in Vercel). Alternatively, deploy `supabase/functions/process-reminders` via `npx supabase functions deploy process-reminders` and schedule it in Supabase Cron.

### 6. Run locally

```bash
npm run dev   # http://localhost:3000
```

## Testing

| Command | Coverage |
|---|---|
| `npm run check` | ESLint + `tsc --noEmit` + all unit tests (Vitest) |
| `npm run test:db` | Live Supabase RLS, ownership-safe FKs, triggers, and atomic RPC tests |
| `npm run test:e2e` | Playwright browser E2E suite (Desktop Chrome + Pixel 7 mobile; runs with `AI_PROVIDER=mock`) |
| `npm run build` | Next.js production build |

## Deployment (Vercel + Supabase)

1. Push the repository to GitHub and import it in Vercel.
2. Add the environment variables from `.env.example` in Vercel Project Settings.
3. Set `NEXT_PUBLIC_SITE_URL` to your production domain and add `https://<domain>/auth/confirm` and `https://<domain>/api/integrations/google-calendar/callback` to Supabase and Google Cloud Console.
4. Deploy — Vercel automatically picks up `vercel.json` to run server-side reminder processing.
