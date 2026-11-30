# Personal OS — Database Schema

Supabase PostgreSQL. This is the **schema starter** from the PRD, followed by issues found during review that the Phase 0 migrations will address. It is not yet a production migration.

## Design rules

1. Every personal record belongs to an authenticated user (`user_id`).
2. Row Level Security (RLS) on **every** user-owned table, including child tables.
3. Foreign-key validation **and** ownership checks when creating relationships.
4. Timestamps stored in UTC; converted using the user's timezone.
5. Transactions when converting inbox entries into tasks/events.
6. Preserve the original inbox entry after conversion.
7. Keep task history when tasks are rescheduled, completed or edited.
8. An AI-generated plan never overwrites a user-edited plan without confirmation.
9. OAuth tokens never stored in a client-readable table (use encrypted server-side storage, e.g. Supabase Vault).

## Entities

| Table | Important fields | Purpose |
|---|---|---|
| profiles | id, timezone, preferences | User settings |
| categories | id, user_id, name, color | Life categories |
| inbox_items | id, content, type, status | Universal capture |
| tasks | id, title, priority, status, due_at | Actionable responsibilities (subtasks via `parent_task_id`) |
| projects | id, name, status | Larger activities |
| goals / milestones | title, target_date / goal_id, completed_at | Long-term goals |
| habits / habit_logs | title, frequency / habit_id, log_date | Routines and history |
| notes | title, content, type | Notes, ideas, references |
| reminders | task_id, remind_at, status | Reminder records |
| events | title, start_at, end_at | Calendar events |
| daily_plans / daily_plan_items | plan_date, status / plan_id, task_id, position | Daily plans |
| task_history | task_id, action | Change history |
| checklists / checklist_items | name / checklist_id, title | Reusable templates |
| integrations | provider, credentials_ref | External connections |

## Core schema starter (from PRD)

```sql
create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  timezone text not null default 'UTC',
  preferences jsonb not null default '{}',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  color text,
  is_default boolean default false,
  created_at timestamptz default now(),
  unique(user_id, name)
);

create table public.inbox_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null,
  item_type text default 'unclassified',
  status text default 'unprocessed',
  ai_confidence numeric,
  ai_metadata jsonb default '{}',
  converted_entity_type text,
  converted_entity_id uuid,
  created_at timestamptz default now(),
  processed_at timestamptz
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text,
  status text default 'active',
  target_date date,
  created_at timestamptz default now()
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  project_id uuid references public.projects(id) on delete set null,
  parent_task_id uuid references public.tasks(id) on delete cascade,
  title text not null,
  description text,
  priority text default 'normal',
  status text default 'inbox',
  due_at timestamptz,
  estimated_minutes integer,
  scheduling_type text default 'flexible',
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  recurrence_rule jsonb,
  source_inbox_id uuid references public.inbox_items(id) on delete set null,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  completed_at timestamptz,
  check (priority in ('low','normal','high','urgent')),
  check (status in ('inbox','pending','in_progress','completed','deferred','cancelled')),
  check (scheduling_type in ('fixed','flexible')),
  check (estimated_minutes is null or estimated_minutes > 0)
);

create table public.daily_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_date date not null,
  status text default 'draft',
  generation_version integer default 1,
  ai_summary text,
  created_at timestamptz default now(),
  confirmed_at timestamptz,
  unique(user_id, plan_date, generation_version)
);

create table public.daily_plan_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.daily_plans(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  position integer not null,
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  is_priority boolean default false,
  scheduling_reason text,
  status text default 'planned',
  unique(plan_id, task_id)
);

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete cascade,
  title text not null,
  remind_at timestamptz not null,
  status text default 'scheduled',
  sent_at timestamptz,
  created_at timestamptz default now()
);

create table public.task_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  action text not null,
  previous_values jsonb,
  new_values jsonb,
  created_at timestamptz default now()
);

create index tasks_user_status_idx on public.tasks(user_id, status);
create index tasks_user_due_idx on public.tasks(user_id, due_at);
create index inbox_user_status_idx on public.inbox_items(user_id, status);
create index reminders_due_idx on public.reminders(remind_at) where status = 'scheduled';
create index daily_plans_user_date_idx on public.daily_plans(user_id, plan_date);
```

## Additional tables (from PRD)

`events`, `notes`, `goals`, `milestones`, `habits`, `habit_logs`, `checklists`, `checklist_items`, `integrations` — as defined in the PRD (section 15), following the same ownership and security pattern.

## Review findings (to fix in migrations)

| # | Issue | Proposed fix |
|---|---|---|
| 1 | No RLS policies | Enable RLS + `select/insert/update/delete` policies `using (user_id = auth.uid())` on every table (`profiles` uses `id`). |
| 2 | FKs don't enforce ownership — a user could link their task to another user's project/category | Add `unique (id, user_id)` on parent tables and composite FKs `(project_id, user_id) references projects(id, user_id)`, etc. |
| 3 | `checklist_items` has no `user_id` | Add `user_id` + composite FK to `checklists`. |
| 4 | `daily_plan_items.task_id` is `not null`, so fixed events can't appear in the plan timeline | Make `task_id` nullable, add nullable `event_id`, `check (num_nonnulls(task_id, event_id) = 1)`. |
| 5 | Free-text status/type columns (`inbox_items.item_type/status`, `daily_plans.status`, `reminders.status`, etc.) lack constraints | Add `check` constraints (or Postgres enums). |
| 6 | No profile created on signup | `on auth.users insert` trigger creating `profiles` row + default categories. |
| 7 | `updated_at` never updates | Generic `set_updated_at()` trigger. |
| 8 | No automatic task history | Trigger on `tasks` update writing to `task_history` (or do it in the service layer — decide in Phase 1). |
| 9 | Recurrence model undefined (`recurrence_rule jsonb`) | Store a validated rule (freq/interval/byweekday/bymonthday) on a template task; generate concrete occurrences (with `recurrence_parent_id`) ahead of time. Decide in Phase 1. |
| 10 | No user availability model | Store working hours / availability in `profiles.preferences` (validated by Zod) for Phase 2. |
| 11 | No AI-vs-user provenance on tasks | Add `origin text check (origin in ('user','ai'))` and `confirmed_at` where relevant. |
| 12 | No `deleted_at` — PRD forbids silent deletion | Soft-delete (`deleted_at`) on tasks/notes/inbox items; hard delete only on explicit user action. |
| 13 | Raw OAuth tokens | `integrations.credentials_ref` points to Supabase Vault secret; table not readable by client for credential columns. |
