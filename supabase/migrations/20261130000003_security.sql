-- =============================================================================
-- Personal OS — 0003 Row Level Security
-- Every table is owner-only. `(select auth.uid())` is used so Postgres
-- evaluates it once per statement (Supabase performance guidance).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- profiles: owner may read/update own row. Insert happens via signup trigger;
-- delete happens via auth.users cascade.
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;

create policy "profiles_select_own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- Standard owner-only CRUD policies for user-owned tables.
-- -----------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'categories','inbox_items','projects','tasks','events',
    'daily_plans','daily_plan_items','reminders',
    'notes','goals','milestones','habits','habit_logs',
    'checklists','checklist_items'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))',
      t || '_select_own', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))',
      t || '_insert_own', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_update_own', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()))',
      t || '_delete_own', t);
  end loop;
end
$$;

-- -----------------------------------------------------------------------------
-- task_history: append-only. Owners can read and insert; no update/delete.
-- -----------------------------------------------------------------------------
alter table public.task_history enable row level security;

create policy "task_history_select_own" on public.task_history
  for select to authenticated using (user_id = (select auth.uid()));

create policy "task_history_insert_own" on public.task_history
  for insert to authenticated with check (user_id = (select auth.uid()));

revoke update, delete on public.task_history from authenticated, anon;

-- -----------------------------------------------------------------------------
-- integrations: clients may read their connection status but never the
-- credentials reference, and may not write (server-side only, service role).
-- -----------------------------------------------------------------------------
alter table public.integrations enable row level security;

create policy "integrations_select_own" on public.integrations
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.integrations from authenticated, anon;
grant select (id, user_id, provider, external_account_id, sync_status, last_synced_at, created_at, updated_at)
  on public.integrations to authenticated;

-- -----------------------------------------------------------------------------
-- anon has no business touching any personal table.
-- -----------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
