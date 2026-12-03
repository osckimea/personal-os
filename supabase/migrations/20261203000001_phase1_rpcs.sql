-- =============================================================================
-- Personal OS — 0005 Phase 1 atomic RPCs
-- All functions use `security invoker` so every read/write runs under the
-- caller's RLS policies and ownership-safe foreign keys.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Atomically convert an inbox item into a task, preserving the original inbox
-- content and recording task_history.
-- -----------------------------------------------------------------------------
create or replace function public.convert_inbox_item_to_task(
  p_inbox_item_id uuid,
  p_title text,
  p_description text default null,
  p_category_id uuid default null,
  p_project_id uuid default null,
  p_priority text default 'normal',
  p_due_at timestamptz default null,
  p_estimated_minutes integer default null,
  p_scheduling_type text default 'flexible',
  p_scheduled_start timestamptz default null,
  p_scheduled_end timestamptz default null,
  p_recurrence_rule jsonb default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_inbox public.inbox_items%rowtype;
  v_task_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  select * into v_inbox
  from public.inbox_items
  where id = p_inbox_item_id
    and user_id = v_user_id
    and deleted_at is null
  for update;

  if not found then
    raise exception 'Inbox item not found' using errcode = 'P0002';
  end if;

  if v_inbox.status = 'processed' then
    raise exception 'Inbox item is already processed' using errcode = '22023';
  end if;

  insert into public.tasks (
    user_id,
    category_id,
    project_id,
    source_inbox_id,
    title,
    description,
    priority,
    status,
    due_at,
    estimated_minutes,
    scheduling_type,
    scheduled_start,
    scheduled_end,
    recurrence_rule,
    origin
  )
  values (
    v_user_id,
    p_category_id,
    p_project_id,
    p_inbox_item_id,
    p_title,
    p_description,
    p_priority,
    'pending',
    p_due_at,
    p_estimated_minutes,
    p_scheduling_type,
    p_scheduled_start,
    p_scheduled_end,
    p_recurrence_rule,
    'user'
  )
  returning id into v_task_id;

  insert into public.task_history (user_id, task_id, action, actor, new_values)
  values (
    v_user_id,
    v_task_id,
    'created',
    'user',
    jsonb_build_object(
      'title', p_title,
      'priority', p_priority,
      'status', 'pending',
      'due_at', p_due_at,
      'source_inbox_id', p_inbox_item_id
    )
  );

  update public.inbox_items
  set item_type = 'task',
      status = 'processed',
      converted_entity_type = 'task',
      converted_entity_id = v_task_id,
      processed_at = now()
  where id = p_inbox_item_id
    and user_id = v_user_id;

  return v_task_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Atomically convert an inbox item into a note or idea, preserving the original
-- inbox content.
-- -----------------------------------------------------------------------------
create or replace function public.convert_inbox_item_to_note(
  p_inbox_item_id uuid,
  p_title text default null,
  p_content text default null,
  p_note_type text default 'note',
  p_category_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_inbox public.inbox_items%rowtype;
  v_note_id uuid;
  v_entity_type text;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_note_type not in ('note', 'idea', 'reference') then
    raise exception 'Invalid note type: %', p_note_type using errcode = '22023';
  end if;

  select * into v_inbox
  from public.inbox_items
  where id = p_inbox_item_id
    and user_id = v_user_id
    and deleted_at is null
  for update;

  if not found then
    raise exception 'Inbox item not found' using errcode = 'P0002';
  end if;

  if v_inbox.status = 'processed' then
    raise exception 'Inbox item is already processed' using errcode = '22023';
  end if;

  insert into public.notes (
    user_id,
    category_id,
    source_inbox_id,
    title,
    content,
    note_type,
    origin
  )
  values (
    v_user_id,
    p_category_id,
    p_inbox_item_id,
    nullif(trim(coalesce(p_title, '')), ''),
    coalesce(nullif(trim(coalesce(p_content, '')), ''), v_inbox.content),
    p_note_type,
    'user'
  )
  returning id into v_note_id;

  v_entity_type := case when p_note_type = 'idea' then 'idea' else 'note' end;

  update public.inbox_items
  set item_type = v_entity_type,
      status = 'processed',
      converted_entity_type = v_entity_type,
      converted_entity_id = v_note_id,
      processed_at = now()
  where id = p_inbox_item_id
    and user_id = v_user_id;

  return v_note_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Atomically complete a task, log task_history, and (if recurring and a next
-- timestamp is provided) generate the next occurrence with unchecked subtasks.
-- Idempotent if the task is already completed.
-- -----------------------------------------------------------------------------
create or replace function public.complete_task_with_recurrence(
  p_task_id uuid,
  p_next_due_at timestamptz default null,
  p_next_scheduled_start timestamptz default null,
  p_next_scheduled_end timestamptz default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_task public.tasks%rowtype;
  v_next_task_id uuid := null;
  v_root_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  select * into v_task
  from public.tasks
  where id = p_task_id
    and user_id = v_user_id
    and deleted_at is null
  for update;

  if not found then
    raise exception 'Task not found' using errcode = 'P0002';
  end if;

  if v_task.status = 'completed' then
    return null;
  end if;

  update public.tasks
  set status = 'completed',
      completed_at = now()
  where id = p_task_id
    and user_id = v_user_id;

  insert into public.task_history (user_id, task_id, action, actor, previous_values, new_values)
  values (
    v_user_id,
    p_task_id,
    'completed',
    'user',
    jsonb_build_object('status', v_task.status),
    jsonb_build_object('status', 'completed')
  );

  if v_task.recurrence_rule is not null
     and v_task.parent_task_id is null
     and (p_next_due_at is not null or p_next_scheduled_start is not null) then
    v_root_id := coalesce(v_task.recurrence_parent_id, v_task.id);

    insert into public.tasks (
      user_id,
      category_id,
      project_id,
      recurrence_parent_id,
      title,
      description,
      priority,
      status,
      due_at,
      estimated_minutes,
      scheduling_type,
      scheduled_start,
      scheduled_end,
      recurrence_rule,
      origin
    )
    values (
      v_user_id,
      v_task.category_id,
      v_task.project_id,
      v_root_id,
      v_task.title,
      v_task.description,
      v_task.priority,
      'pending',
      p_next_due_at,
      v_task.estimated_minutes,
      case when v_task.scheduling_type = 'fixed' and p_next_scheduled_start is not null then 'fixed' else 'flexible' end,
      p_next_scheduled_start,
      p_next_scheduled_end,
      v_task.recurrence_rule,
      'user'
    )
    returning id into v_next_task_id;

    -- Copy direct subtasks reset to pending
    insert into public.tasks (
      user_id,
      category_id,
      project_id,
      parent_task_id,
      title,
      description,
      priority,
      status,
      estimated_minutes,
      scheduling_type,
      origin
    )
    select
      v_user_id,
      category_id,
      project_id,
      v_next_task_id,
      title,
      description,
      priority,
      'pending',
      estimated_minutes,
      'flexible',
      'user'
    from public.tasks
    where parent_task_id = p_task_id
      and user_id = v_user_id
      and deleted_at is null
    order by created_at asc;

    insert into public.task_history (user_id, task_id, action, actor, new_values)
    values (
      v_user_id,
      v_next_task_id,
      'created',
      'system',
      jsonb_build_object(
        'title', v_task.title,
        'due_at', p_next_due_at,
        'recurrence_parent_id', v_root_id
      )
    );
  end if;

  return v_next_task_id;
end;
$$;

grant execute on function public.convert_inbox_item_to_task(uuid, text, text, uuid, uuid, text, timestamptz, integer, text, timestamptz, timestamptz, jsonb) to authenticated;
grant execute on function public.convert_inbox_item_to_note(uuid, text, text, text, uuid) to authenticated;
grant execute on function public.complete_task_with_recurrence(uuid, timestamptz, timestamptz, timestamptz) to authenticated;
