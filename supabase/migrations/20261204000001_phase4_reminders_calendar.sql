-- =============================================================================
-- Personal OS — 0008 Phase 4 reminders & calendar
-- 1. Server-only integration_secrets table (zero client access)
-- 2. Deduplicated reminder index for deadline & overdue reminders
-- 3. Service-role RPCs for duplicate-proof server-side reminder delivery
-- =============================================================================

-- -----------------------------------------------------------------------------
-- integration_secrets: server-only OAuth token storage.
-- RLS enabled with ZERO policies for authenticated/anon + explicit REVOKE ALL.
-- Only service_role (server-side route handlers / edge functions) can access.
-- -----------------------------------------------------------------------------
create table public.integration_secrets (
  id uuid primary key default gen_random_uuid(),
  integration_id uuid not null unique references public.integrations(id) on delete cascade,
  access_token text not null,
  refresh_token text,
  expires_at timestamptz,
  scope text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.integration_secrets enable row level security;
revoke all on public.integration_secrets from public, anon, authenticated;

create trigger integration_secrets_set_updated_at
  before update on public.integration_secrets
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Prevent duplicate active deadline/overdue reminders for the same task.
-- -----------------------------------------------------------------------------
create unique index reminders_unique_active_task_type_uidx
  on public.reminders(user_id, task_id, reminder_type)
  where task_id is not null
    and status in ('scheduled', 'sending')
    and reminder_type in ('deadline', 'overdue');

-- -----------------------------------------------------------------------------
-- enqueue_overdue_reminders: server-side job helper (service_role only).
-- Finds active tasks past due_at that don't already have an active or recently
-- sent overdue reminder and inserts scheduled reminders.
-- -----------------------------------------------------------------------------
create or replace function public.enqueue_overdue_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inserted integer := 0;
begin
  with overdue_tasks as (
    select t.id, t.user_id, t.title
    from public.tasks t
    where t.deleted_at is null
      and t.parent_task_id is null
      and t.status in ('inbox', 'pending', 'in_progress', 'waiting')
      and t.due_at is not null
      and t.due_at < now()
      and not exists (
        select 1
        from public.reminders r
        where r.user_id = t.user_id
          and r.task_id = t.id
          and r.reminder_type = 'overdue'
          and (
            r.status in ('scheduled', 'sending')
            or (r.status in ('sent', 'dismissed') and r.created_at > now() - interval '24 hours')
          )
      )
  )
  insert into public.reminders (user_id, task_id, title, reminder_type, remind_at, status)
  select
    ot.user_id,
    ot.id,
    'Overdue: ' || ot.title,
    'overdue',
    now(),
    'scheduled'
  from overdue_tasks ot
  on conflict do nothing;

  get diagnostics v_inserted = row_count;
  return v_inserted;
end;
$$;

revoke execute on function public.enqueue_overdue_reminders() from public, anon, authenticated;
grant execute on function public.enqueue_overdue_reminders() to service_role;

-- -----------------------------------------------------------------------------
-- claim_due_reminders: atomically claims due scheduled reminders using
-- FOR UPDATE SKIP LOCKED so concurrent cron workers never send duplicates.
-- -----------------------------------------------------------------------------
create or replace function public.claim_due_reminders(p_limit integer default 50)
returns setof public.reminders
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with due as (
    select r.id
    from public.reminders r
    where r.status = 'scheduled'
      and r.remind_at <= now()
    order by r.remind_at asc
    limit greatest(1, least(coalesce(p_limit, 50), 200))
    for update skip locked
  )
  update public.reminders r
  set status = 'sending',
      updated_at = now()
  from due
  where r.id = due.id
  returning r.*;
end;
$$;

revoke execute on function public.claim_due_reminders(integer) from public, anon, authenticated;
grant execute on function public.claim_due_reminders(integer) to service_role;
