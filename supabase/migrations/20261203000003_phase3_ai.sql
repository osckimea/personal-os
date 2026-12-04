-- =============================================================================
-- Personal OS — 0007 Phase 3 AI conversation history
-- Stores user/assistant turns and structured proposed actions (requiring
-- explicit user approval before execution). Owner-only RLS.
-- =============================================================================

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null check (char_length(content) between 1 and 20000),
  proposed_actions jsonb not null default '[]'::jsonb
    check (jsonb_typeof(proposed_actions) = 'array'),
  action_status text not null default 'none'
    check (action_status in ('none','pending','approved','rejected')),
  created_at timestamptz not null default now()
);

create index ai_messages_user_created_idx
  on public.ai_messages(user_id, created_at desc);

alter table public.ai_messages enable row level security;

create policy "ai_messages_select_own" on public.ai_messages
  for select to authenticated using (user_id = (select auth.uid()));

create policy "ai_messages_insert_own" on public.ai_messages
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "ai_messages_update_own" on public.ai_messages
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "ai_messages_delete_own" on public.ai_messages
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.ai_messages from anon;
