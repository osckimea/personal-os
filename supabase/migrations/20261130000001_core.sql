-- =============================================================================
-- Personal OS — 0001 core schema
-- Core entities needed for the MVP: profiles, categories, inbox, projects,
-- tasks, events, daily plans, reminders and task history.
--
-- Ownership-safe relationships: every user-owned parent table exposes
-- unique (id, user_id), and children reference it with composite foreign keys
-- so a row can never be linked to another user's row. (Requires Postgres 15+
-- for `on delete set null (col)` column lists.)
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- profiles: one row per auth user (created by trigger in 0004)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) <= 100),
  timezone text not null default 'UTC',
  preferences jsonb not null default '{}'::jsonb,
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(preferences) = 'object')
);

-- -----------------------------------------------------------------------------
-- categories: life areas (Work, Health, ...)
-- -----------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  color text check (color is null or color ~ '^#[0-9a-fA-F]{6}$'),
  is_default boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, name),
  unique (id, user_id)
);

-- -----------------------------------------------------------------------------
-- inbox_items: universal capture. Original `content` is never modified by AI.
-- -----------------------------------------------------------------------------
create table public.inbox_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 10000),
  item_type text not null default 'unclassified'
    check (item_type in ('unclassified','task','event','note','idea','goal','multiple')),
  status text not null default 'unprocessed'
    check (status in ('unprocessed','processing','needs_clarification','processed','archived')),
  ai_confidence numeric check (ai_confidence is null or (ai_confidence >= 0 and ai_confidence <= 1)),
  ai_metadata jsonb not null default '{}'::jsonb,
  converted_entity_type text
    check (converted_entity_type is null or converted_entity_type in ('task','event','note','idea','goal','multiple')),
  converted_entity_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  processed_at timestamptz,
  deleted_at timestamptz,
  unique (id, user_id)
);

-- -----------------------------------------------------------------------------
-- projects
-- -----------------------------------------------------------------------------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid,
  name text not null check (char_length(name) between 1 and 200),
  description text,
  status text not null default 'active'
    check (status in ('active','on_hold','completed','archived')),
  target_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (category_id, user_id)
    references public.categories(id, user_id) on delete set null (category_id)
);

-- -----------------------------------------------------------------------------
-- tasks (subtasks use parent_task_id)
-- -----------------------------------------------------------------------------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid,
  project_id uuid,
  parent_task_id uuid,
  recurrence_parent_id uuid,
  source_inbox_id uuid,
  title text not null check (char_length(title) between 1 and 500),
  description text,
  priority text not null default 'normal'
    check (priority in ('low','normal','high','urgent')),
  status text not null default 'pending'
    check (status in ('inbox','pending','in_progress','waiting','completed','deferred','cancelled')),
  due_at timestamptz,
  estimated_minutes integer check (estimated_minutes is null or (estimated_minutes > 0 and estimated_minutes <= 1440)),
  scheduling_type text not null default 'flexible'
    check (scheduling_type in ('fixed','flexible')),
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  recurrence_rule jsonb,
  defer_count integer not null default 0 check (defer_count >= 0),
  origin text not null default 'user' check (origin in ('user','ai')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  deleted_at timestamptz,
  unique (id, user_id),
  check (parent_task_id is null or parent_task_id <> id),
  check (scheduled_end is null or scheduled_start is null or scheduled_end > scheduled_start),
  check (scheduling_type <> 'fixed' or scheduled_start is not null),
  check (recurrence_rule is null or jsonb_typeof(recurrence_rule) = 'object'),
  check ((status = 'completed') = (completed_at is not null)),
  foreign key (category_id, user_id)
    references public.categories(id, user_id) on delete set null (category_id),
  foreign key (project_id, user_id)
    references public.projects(id, user_id) on delete set null (project_id),
  foreign key (parent_task_id, user_id)
    references public.tasks(id, user_id) on delete cascade,
  foreign key (recurrence_parent_id, user_id)
    references public.tasks(id, user_id) on delete set null (recurrence_parent_id),
  foreign key (source_inbox_id, user_id)
    references public.inbox_items(id, user_id) on delete set null (source_inbox_id)
);

-- -----------------------------------------------------------------------------
-- events: fixed calendar commitments (local or synced)
-- -----------------------------------------------------------------------------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid,
  source_inbox_id uuid,
  title text not null check (char_length(title) between 1 and 500),
  description text,
  location text,
  start_at timestamptz not null,
  end_at timestamptz not null,
  is_all_day boolean not null default false,
  source text not null default 'local' check (source in ('local','google')),
  external_event_id text,
  origin text not null default 'user' check (origin in ('user','ai','sync')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  check (end_at > start_at),
  foreign key (category_id, user_id)
    references public.categories(id, user_id) on delete set null (category_id),
  foreign key (source_inbox_id, user_id)
    references public.inbox_items(id, user_id) on delete set null (source_inbox_id)
);

create unique index events_external_uidx
  on public.events(user_id, source, external_event_id)
  where external_event_id is not null;

-- -----------------------------------------------------------------------------
-- daily_plans: each regeneration is a new version; user-edited plans are never
-- overwritten (application rule, enforced in the planning service).
-- -----------------------------------------------------------------------------
create table public.daily_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_date date not null,
  status text not null default 'draft'
    check (status in ('draft','confirmed','superseded')),
  generation_version integer not null default 1 check (generation_version > 0),
  is_user_edited boolean not null default false,
  ai_summary text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  confirmed_at timestamptz,
  unique (user_id, plan_date, generation_version),
  unique (id, user_id)
);

-- At most one non-superseded plan per day.
create unique index daily_plans_one_active_uidx
  on public.daily_plans(user_id, plan_date)
  where status <> 'superseded';

-- -----------------------------------------------------------------------------
-- daily_plan_items: a task OR an event placed in a day's plan
-- -----------------------------------------------------------------------------
create table public.daily_plan_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null,
  task_id uuid,
  event_id uuid,
  position integer not null check (position >= 0),
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  is_priority boolean not null default false,
  scheduling_reason text,
  status text not null default 'planned'
    check (status in ('planned','in_progress','completed','deferred','skipped','cancelled')),
  origin text not null default 'ai' check (origin in ('ai','rule','user')),
  user_modified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(task_id, event_id) = 1),
  check (scheduled_end is null or scheduled_start is null or scheduled_end > scheduled_start),
  unique (plan_id, task_id),
  unique (plan_id, event_id),
  foreign key (plan_id, user_id)
    references public.daily_plans(id, user_id) on delete cascade,
  foreign key (task_id, user_id)
    references public.tasks(id, user_id) on delete cascade,
  foreign key (event_id, user_id)
    references public.events(id, user_id) on delete cascade
);

-- -----------------------------------------------------------------------------
-- reminders
-- -----------------------------------------------------------------------------
create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid,
  event_id uuid,
  title text not null check (char_length(title) between 1 and 500),
  reminder_type text not null default 'custom'
    check (reminder_type in ('deadline','follow_up','overdue','event','custom')),
  remind_at timestamptz not null,
  status text not null default 'scheduled'
    check (status in ('scheduled','sending','sent','dismissed','cancelled','failed')),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(task_id, event_id) <= 1),
  foreign key (task_id, user_id)
    references public.tasks(id, user_id) on delete cascade,
  foreign key (event_id, user_id)
    references public.events(id, user_id) on delete cascade
);

-- -----------------------------------------------------------------------------
-- task_history: append-only audit log
-- -----------------------------------------------------------------------------
create table public.task_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid not null,
  action text not null
    check (action in ('created','updated','completed','reopened','deferred','rescheduled','cancelled','deleted','restored')),
  actor text not null default 'user' check (actor in ('user','ai','system')),
  previous_values jsonb,
  new_values jsonb,
  created_at timestamptz not null default now(),
  foreign key (task_id, user_id)
    references public.tasks(id, user_id) on delete cascade
);

-- -----------------------------------------------------------------------------
-- Indexes
-- -----------------------------------------------------------------------------
create index tasks_user_status_idx on public.tasks(user_id, status) where deleted_at is null;
create index tasks_user_due_idx on public.tasks(user_id, due_at) where deleted_at is null;
create index tasks_parent_idx on public.tasks(parent_task_id) where parent_task_id is not null;
create index tasks_project_idx on public.tasks(project_id) where project_id is not null;
create index inbox_user_status_idx on public.inbox_items(user_id, status) where deleted_at is null;
create index events_user_start_idx on public.events(user_id, start_at) where deleted_at is null;
create index reminders_due_idx on public.reminders(remind_at) where status = 'scheduled';
create index daily_plans_user_date_idx on public.daily_plans(user_id, plan_date);
create index daily_plan_items_plan_idx on public.daily_plan_items(plan_id, position);
create index task_history_task_idx on public.task_history(task_id, created_at desc);
