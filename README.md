# Personal OS

AI-powered personal productivity and life-management web app. It keeps a complete picture of your responsibilities in the background and prepares a manageable daily plan in the foreground.

> **Status:** Phase 0 (foundation): authentication, secured database schema, responsive app shell. See [docs/DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md).

## Stack

Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS 4 · shadcn/ui · Supabase (Postgres + Auth) · Zod · Vitest · Playwright

## Project layout

```
docs/                 Product docs: PRD, user flows, schema, planning engine, dev plan
.agents/rules/        Project rules for coding agents
src/
  app/(auth)/         Public routes: /login, /signup
  app/(app)/          Protected routes: /today, /inbox, /tasks, /calendar, /goals, /knowledge, /settings
  app/auth/confirm/   Email-confirmation callback
  components/         Shared UI (ui/ = shadcn, layout/ = app shell)
  features/<module>/  Feature UI, server actions and Zod schemas
  services/           Server-side data access (the only layer that queries Supabase)
  lib/supabase/       Browser/server clients and session-refresh proxy helper
  lib/ai, lib/planning  Interfaces for later phases
  proxy.ts            Refreshes the session and protects routes (Next 16 replacement for middleware)
supabase/migrations/  SQL migrations (schema, RLS, triggers)
tests/unit, tests/db, tests/e2e
```

**Data access rule:** UI → server action → `services/*` → Supabase. Components never query tables directly.

## Setup

### 1. Install

```bash
npm install
npx playwright install chromium   # only needed for e2e tests
```

### 2. Supabase project

1. Create a project at [supabase.com/dashboard](https://supabase.com/dashboard).
2. Copy `.env.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Project Settings → API).
   - `SUPABASE_SERVICE_ROLE_KEY`: **test scripts only**, never used by the app. Never expose it or commit it.
3. In **Authentication → URL Configuration**, set the Site URL to `http://localhost:3000` and add `http://localhost:3000/auth/confirm` to the redirect URLs.

### 3. Apply the database migrations

```bash
npx supabase login           # opens the browser once
npm run db:link -- --project-ref <your-project-ref>
npm run db:push              # applies supabase/migrations/*
npm run db:types             # regenerates src/types/database.ts from the live schema
```

### 4. Run

```bash
npm run dev        # http://localhost:3000
```

## Testing

| Command | What it checks |
|---|---|
| `npm run check` | Lint + typecheck + unit tests |
| `npm test` | Unit tests (schemas, redirect safety, timezone handling) |
| `npm run test:db` | Row Level Security against your Supabase project: creates two temporary users and verifies isolation, ownership-safe foreign keys, append-only history, hidden credentials |
| `npm run test:e2e` | Browser smoke tests (desktop + mobile): auth redirects, sign in/out, settings persistence |

`test:db` and `test:e2e` need `.env.local` with the service role key. They create throwaway `@example.com` users and delete them afterwards.

## Security model

- Every user-owned table has RLS with owner-only policies; `anon` has no table access.
- Child rows use composite `(id, user_id)` foreign keys, so a row can never be linked to another user's data.
- `task_history` is append-only. Integration credentials are stored server-side (Vault), and the client can't read `credentials_ref`.
- Secrets stay server-side. Only the URL and publishable key reach the browser.

## Environment variables

See [.env.example](.env.example).

## Deployment

Planned: Vercel + Supabase. Set the same env vars in Vercel (excluding `SUPABASE_SERVICE_ROLE_KEY` unless a server feature needs it), set `NEXT_PUBLIC_SITE_URL` to the production URL, and add `<prod-url>/auth/confirm` to Supabase redirect URLs.
