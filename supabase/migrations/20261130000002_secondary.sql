-- =============================================================================
-- Personal OS — 0002 secondary schema
-- Notes, goals, milestones, habits, checklists and integrations.
-- Same ownership pattern as 0001.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- notes: notes, ideas and saved references
-- -----------------------------------------------------------------------------
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid,
  source_inbox_id uuid,
  title text check (title is null or char_length(title) <= 500),
  content text not null check (char_length(content) between 1 and 100000),
  note_type text not null default 'note' check (note_type in ('note','idea','reference')),
  url text,
  origin text not null default 'user' check (origin in ('user','ai')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (category_id, user_id)
    references public.categories(id, user_id) on delete set null (category_id),
  foreign key (source_inbox_id, user_id)
    references public.inbox_items(id, user_id) on delete set null (source_inbox_id)
);

-- -----------------------------------------------------------------------------
-- goals and milestones
-- -----------------------------------------------------------------------------
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid,
  source_inbox_id uuid,
  title text not null check (char_length(title) between 1 and 500),
  description text,
  target_date date,
  status text not null default 'active'
    check (status in ('active','paused','achieved','abandoned')),
  origin text not null default 'user' check (origin in ('user','ai')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id),
  foreign key (category_id, user_id)
    references public.categories(id, user_id) on delete set null (category_id),
  foreign key (source_inbox_id, user_id)
    references public.inbox_items(id, user_id) on delete set null (source_inbox_id)
);

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null,
  title text not null check (char_length(title) between 1 and 500),
  target_date date,
  position integer not null default 0,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (goal_id, user_id)
    references public.goals(id, user_id) on delete cascade
);

-- Context links: projects can serve a goal.
alter table public.projects add column goal_id uuid;
alter table public.projects add constraint projects_goal_fk
  foreign key (goal_id, user_id)
  references public.goals(id, user_id) on delete set null (goal_id);

-- -----------------------------------------------------------------------------
-- habits and habit_logs
-- -----------------------------------------------------------------------------
create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid,
  goal_id uuid,
  title text not null check (char_length(title) between 1 and 200),
  frequency jsonb not null default '{}'::jsonb check (jsonb_typeof(frequency) = 'object'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (category_id, user_id)
    references public.categories(id, user_id) on delete set null (category_id),
  foreign key (goal_id, user_id)
    references public.goals(id, user_id) on delete set null (goal_id)
);

create table public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  habit_id uuid not null,
  log_date date not null,
  status text not null check (status in ('done','skipped','missed')),
  created_at timestamptz not null default now(),
  unique (habit_id, log_date),
  foreign key (habit_id, user_id)
    references public.habits(id, user_id) on delete cascade
);

-- -----------------------------------------------------------------------------
-- checklists (reusable templates)
-- -----------------------------------------------------------------------------
create table public.checklists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  checklist_id uuid not null,
  title text not null check (char_length(title) between 1 and 500),
  position integer not null default 0,
  foreign key (checklist_id, user_id)
    references public.checklists(id, user_id) on delete cascade
);

-- -----------------------------------------------------------------------------
-- integrations: OAuth tokens are NOT stored here. credentials_ref points to a
-- server-side secret (Supabase Vault). Clients cannot read credentials_ref
-- (column privileges in 0003).
-- -----------------------------------------------------------------------------
create table public.integrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('google_calendar')),
  external_account_id text,
  credentials_ref text,
  sync_status text not null default 'disconnected'
    check (sync_status in ('disconnected','connected','syncing','error')),
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider)
);

-- -----------------------------------------------------------------------------
-- Indexes
-- -----------------------------------------------------------------------------
create index notes_user_type_idx on public.notes(user_id, note_type) where deleted_at is null;
create index goals_user_status_idx on public.goals(user_id, status) where deleted_at is null;
create index milestones_goal_idx on public.milestones(goal_id, position);
create index habit_logs_habit_date_idx on public.habit_logs(habit_id, log_date desc);
create index checklist_items_list_idx on public.checklist_items(checklist_id, position);
