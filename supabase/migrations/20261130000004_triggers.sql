-- =============================================================================
-- Personal OS — 0004 triggers
-- updated_at maintenance, timezone validation, and profile + default
-- categories on signup.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- updated_at
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles','inbox_items','projects','tasks','events',
    'daily_plans','daily_plan_items','reminders',
    'notes','goals','habits','checklists','integrations'
  ]
  loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_set_updated_at', t);
  end loop;
end
$$;

-- -----------------------------------------------------------------------------
-- Timezone validation (IANA names only)
-- -----------------------------------------------------------------------------
create or replace function public.validate_profile_timezone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Invalid timezone: %', new.timezone using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger profiles_validate_timezone
  before insert or update of timezone on public.profiles
  for each row execute function public.validate_profile_timezone();

-- -----------------------------------------------------------------------------
-- Prevent clients from changing the creation timestamp on profiles.
-- -----------------------------------------------------------------------------
create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.id = old.id;
  new.created_at = old.created_at;
  return new;
end;
$$;

create trigger profiles_protect_columns
  before update on public.profiles
  for each row execute function public.protect_profile_columns();

-- -----------------------------------------------------------------------------
-- On signup: create profile + default life categories.
-- display_name and timezone may be passed via signUp options.data.
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  tz text := coalesce(new.raw_user_meta_data ->> 'timezone', 'UTC');
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = tz) then
    tz := 'UTC';
  end if;

  insert into public.profiles (id, display_name, timezone)
  values (
    new.id,
    nullif(left(trim(new.raw_user_meta_data ->> 'display_name'), 100), ''),
    tz
  );

  insert into public.categories (user_id, name, color, is_default, position)
  values
    (new.id, 'Personal', '#6366f1', true, 0),
    (new.id, 'Work',     '#0ea5e9', true, 1),
    (new.id, 'Health',   '#10b981', true, 2),
    (new.id, 'Home',     '#f59e0b', true, 3),
    (new.id, 'Finances', '#ef4444', true, 4),
    (new.id, 'Learning', '#8b5cf6', true, 5);

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
