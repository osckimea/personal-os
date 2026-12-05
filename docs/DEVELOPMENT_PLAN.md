# Personal OS — Development Plan

Build in phases. Build and test each phase before moving on. Don't jump to the AI assistant first: AI is only useful with reliable data.

| Phase | Focus | Deliverable |
|---|---|---|
| 0 | Foundation: Next.js + TS, Tailwind + shadcn/ui, Supabase, auth, migrations, architecture | A working, authenticated application |
| 1 | Interface and task management: navigation, Today, inbox, tasks, categories, priorities, subtasks, projects, recurrence | Capture and manage responsibilities |
| 2 | **Daily planning engine** (most important): retrieval, available time, plan generation, ranking, fixed/flexible, manual editing, carry-forward, summaries | The app can prepare your day |
| 3 | AI assistant: NL capture, categorization, breakdown, clarifying questions, recommendations, controlled actions, history | Talk to the app naturally |
| 4 | Reminders and calendar: scheduling, overdue, follow-ups, calendar UI, Google Calendar OAuth, conflicts, free time | Actively prevents forgotten commitments |
| 5 | Personal development: goals, milestones, habits, notes, references, search, weekly reflection | Complete personal management system |
| 6 | Advanced intelligence: neglected-responsibility detection, feedback learning, personalization, proactive reminders | A more intelligent assistant |

## MVP (first milestone)
1. A functional Today dashboard.
2. A universal inbox.
3. A proper task management system.
4. An AI-powered daily planning engine.
5. Reminders and unfinished-task management.

## Phase prompts
The seven phase prompts from the original PRD (Initialize project, Build UI, Task system & inbox, Daily planning engine, Integrate AI, Reminders & calendar, Testing & refinement) are used one at a time, in order.

## Status

| Phase | Status |
|---|---|
| 0 — Foundation | Done: auth, schema/RLS migrations pushed, live types generated, app shell, unit + RLS + Playwright desktop/mobile tests and production build all passing |
| 1 — Interface & task management | Done: Universal Inbox (capture, classify, atomic convert to task/note), Tasks/Subtasks/Projects/Categories CRUD, deferral, recurring tasks, live Today dashboard, 30 unit + 17 DB/RLS + 10 E2E tests passing |
| 2 — Daily planning engine | Done: pure deterministic planning engine (fixed/flexible slots, conflict detection, multi-factor ranking, buffer cap), atomic versioned plan RPC protecting user edits, interactive Today plan + unfinished carry-forward, Settings preferences, 36 unit + 18 DB/RLS + 12 E2E tests passing |
| 3 — AI assistant | Done: server-side `@google/genai` (`gemini-3.8-flash`) behind replaceable `AIProvider`, Zod-validated structured outputs, Inbox AI categorization + clarifying questions, Task AI breakdown, Today AI briefing, global AI Assistant drawer with persistent `ai_messages` history and approval-gated controlled actions, 42 unit + 19 DB/RLS + 14 E2E tests passing |
| 4 — Reminders & calendar | Done: interactive Day/Week `/calendar` with local Event CRUD, conflict & free-time detection, Google Calendar read-only OAuth sync (`integration_secrets` server-only storage), Reminders (create, snooze, dismiss, overdue detection, header bell), server-side cron endpoint & Supabase Edge Function (`claim_due_reminders`, `enqueue_overdue_reminders`), 47 unit + DB/RLS + desktop/mobile E2E tests passing |
| 5 — Personal development | Done: Goals & Milestones with progress bars, Habits with 7-day check-in grid & streak calculator, live Weekly Review & reflection capture, Knowledge library (Notes/Ideas/References), Universal Search across all modules (`/api/search`, Knowledge, `Ctrl+K`), 51 unit + DB/RLS + desktop/mobile E2E tests passing |
| 6 — Advanced intelligence | Done: neglected-responsibility detector & proactive Today insights card, cross-module approval-gated AI actions (`create_reminder`, `create_goal`, `create_event`), `vercel.json` reminder cron, comprehensive README, all 54 unit + DB/RLS + desktop/mobile E2E tests and production build passing |
