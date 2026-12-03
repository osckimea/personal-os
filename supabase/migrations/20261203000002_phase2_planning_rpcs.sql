-- =============================================================================
-- Personal OS — 0006 Phase 2 planning RPCs
-- Atomic daily plan generation & versioning. Runs as `security invoker` so
-- RLS and ownership-safe foreign keys are enforced on every write.
-- =============================================================================

create or replace function public.save_generated_daily_plan(
  p_plan_date date,
  p_summary text,
  p_items jsonb default '[]'::jsonb,
  p_force boolean default false
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing public.daily_plans%rowtype;
  v_next_version integer;
  v_plan_id uuid;
  v_item jsonb;
  v_idx integer := 0;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' then
    raise exception 'p_items must be a JSON array' using errcode = '22023';
  end if;

  -- Lock the current active plan for this date (if any).
  select * into v_existing
  from public.daily_plans
  where user_id = v_user_id
    and plan_date = p_plan_date
    and status <> 'superseded'
  for update;

  if found then
    if (v_existing.is_user_edited or v_existing.status = 'confirmed') and not p_force then
      raise exception 'PLAN_REQUIRES_CONFIRMATION' using errcode = 'P0001';
    end if;

    update public.daily_plans
    set status = 'superseded'
    where id = v_existing.id
      and user_id = v_user_id;
  end if;

  select coalesce(max(generation_version), 0) + 1
  into v_next_version
  from public.daily_plans
  where user_id = v_user_id
    and plan_date = p_plan_date;

  insert into public.daily_plans (
    user_id,
    plan_date,
    status,
    generation_version,
    is_user_edited,
    ai_summary
  )
  values (
    v_user_id,
    p_plan_date,
    'draft',
    v_next_version,
    false,
    p_summary
  )
  returning id into v_plan_id;

  for v_item in select value from jsonb_array_elements(coalesce(p_items, '[]'::jsonb))
  loop
    insert into public.daily_plan_items (
      user_id,
      plan_id,
      task_id,
      event_id,
      position,
      scheduled_start,
      scheduled_end,
      is_priority,
      scheduling_reason,
      status,
      origin,
      user_modified
    )
    values (
      v_user_id,
      v_plan_id,
      nullif(v_item ->> 'task_id', '')::uuid,
      nullif(v_item ->> 'event_id', '')::uuid,
      coalesce((v_item ->> 'position')::integer, v_idx),
      nullif(v_item ->> 'scheduled_start', '')::timestamptz,
      nullif(v_item ->> 'scheduled_end', '')::timestamptz,
      coalesce((v_item ->> 'is_priority')::boolean, false),
      nullif(v_item ->> 'scheduling_reason', ''),
      coalesce(nullif(v_item ->> 'status', ''), 'planned'),
      coalesce(nullif(v_item ->> 'origin', ''), 'rule'),
      false
    );
    v_idx := v_idx + 1;
  end loop;

  return v_plan_id;
end;
$$;

grant execute on function public.save_generated_daily_plan(date, text, jsonb, boolean) to authenticated;
