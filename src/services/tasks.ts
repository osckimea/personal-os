import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/services/profile";
import { computeNextOccurrence, parseRecurrenceRule } from "@/lib/recurrence";
import type { Database, Json } from "@/types/database";
import type { TaskInput, TaskStatus } from "@/features/tasks/schemas";

export type TaskRow = Database["public"]["Tables"]["tasks"]["Row"];
export type TaskHistoryRow = Database["public"]["Tables"]["task_history"]["Row"];

export type TaskWithSubtasks = TaskRow & {
  subtasks: TaskRow[];
};

const PRIORITY_RANK: Record<string, number> = {
  urgent: 0,
  high: 1,
  normal: 2,
  low: 3,
};

/** List all non-deleted top-level tasks with their direct subtasks attached. */
export async function listTasks(): Promise<TaskWithSubtasks[]> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("tasks")
    .select("*")
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Failed to load tasks: ${error.message}`);

  const subtasksByParent = new Map<string, TaskRow[]>();
  const topLevel: TaskRow[] = [];

  for (const row of data ?? []) {
    if (row.parent_task_id) {
      const list = subtasksByParent.get(row.parent_task_id) ?? [];
      list.push(row);
      subtasksByParent.set(row.parent_task_id, list);
    } else {
      topLevel.push(row);
    }
  }

  for (const list of subtasksByParent.values()) {
    list.sort((a, b) => a.created_at.localeCompare(b.created_at));
  }

  topLevel.sort((a, b) => {
    const aDone = a.status === "completed" || a.status === "cancelled" ? 1 : 0;
    const bDone = b.status === "completed" || b.status === "cancelled" ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    const pa = PRIORITY_RANK[a.priority] ?? 2;
    const pb = PRIORITY_RANK[b.priority] ?? 2;
    if (pa !== pb) return pa - pb;
    if (a.due_at && b.due_at) return a.due_at.localeCompare(b.due_at);
    if (a.due_at) return -1;
    if (b.due_at) return 1;
    return b.created_at.localeCompare(a.created_at);
  });

  return topLevel.map((t) => ({
    ...t,
    subtasks: subtasksByParent.get(t.id) ?? [],
  }));
}

export async function getTaskHistory(taskId: string): Promise<TaskHistoryRow[]> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("task_history")
    .select("*")
    .eq("user_id", user.id)
    .eq("task_id", taskId)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) throw new Error(`Failed to load task history: ${error.message}`);
  return data ?? [];
}

async function logHistory(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  taskId: string,
  action: Database["public"]["Tables"]["task_history"]["Insert"]["action"],
  previousValues?: Json | null,
  newValues?: Json | null,
) {
  await supabase.from("task_history").insert({
    user_id: userId,
    task_id: taskId,
    action,
    actor: "user",
    previous_values: previousValues ?? null,
    new_values: newValues ?? null,
  });
}

export async function createTask(input: TaskInput): Promise<TaskRow> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("tasks")
    .insert({
      user_id: user.id,
      title: input.title,
      description: input.description,
      category_id: input.categoryId,
      project_id: input.projectId,
      parent_task_id: input.parentTaskId,
      priority: input.priority,
      status: "pending",
      due_at: input.dueAt,
      estimated_minutes: input.estimatedMinutes,
      scheduling_type: input.schedulingType,
      scheduled_start: input.scheduledStart,
      scheduled_end: input.scheduledEnd,
      recurrence_rule: (input.recurrenceRule ?? null) as Json | null,
      origin: "user",
    })
    .select("*")
    .single();

  if (error) throw new Error(`Failed to create task: ${error.message}`);

  await logHistory(supabase, user.id, data.id, "created", null, {
    title: data.title,
    priority: data.priority,
    due_at: data.due_at,
  });

  return data;
}

export async function updateTask(id: string, input: TaskInput): Promise<TaskRow> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data: prev, error: fetchErr } = await supabase
    .from("tasks")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .single();

  if (fetchErr || !prev) throw new Error("Task not found.");

  const { data, error } = await supabase
    .from("tasks")
    .update({
      title: input.title,
      description: input.description,
      category_id: input.categoryId,
      project_id: input.projectId,
      priority: input.priority,
      due_at: input.dueAt,
      estimated_minutes: input.estimatedMinutes,
      scheduling_type: input.schedulingType,
      scheduled_start: input.scheduledStart,
      scheduled_end: input.scheduledEnd,
      recurrence_rule: (input.recurrenceRule ?? null) as Json | null,
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .select("*")
    .single();

  if (error) throw new Error(`Failed to update task: ${error.message}`);

  const rescheduled = prev.due_at !== data.due_at || prev.scheduled_start !== data.scheduled_start;
  await logHistory(
    supabase,
    user.id,
    data.id,
    rescheduled ? "rescheduled" : "updated",
    { title: prev.title, priority: prev.priority, due_at: prev.due_at, scheduled_start: prev.scheduled_start },
    { title: data.title, priority: data.priority, due_at: data.due_at, scheduled_start: data.scheduled_start },
  );

  return data;
}

/**
 * Completes a task atomically. If it has a recurrence_rule, computes the next
 * occurrence in the user's timezone and spawns it in the same DB transaction.
 * Returns the next occurrence's ID (or null).
 */
export async function completeTask(id: string): Promise<{ nextTaskId: string | null }> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data: task, error: fetchErr } = await supabase
    .from("tasks")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .single();

  if (fetchErr || !task) throw new Error("Task not found.");

  let nextDueAt: string | undefined;
  let nextScheduledStart: string | undefined;
  let nextScheduledEnd: string | undefined;

  const rule = parseRecurrenceRule(task.recurrence_rule);
  if (rule && !task.parent_task_id) {
    const baseDue = task.due_at ? new Date(task.due_at) : new Date();
    const nextDue = computeNextOccurrence(baseDue, rule, user.timezone);
    if (nextDue) nextDueAt = nextDue.toISOString();

    if (task.scheduled_start) {
      const start = new Date(task.scheduled_start);
      const nextStart = computeNextOccurrence(start, rule, user.timezone);
      if (nextStart) {
        nextScheduledStart = nextStart.toISOString();
        if (task.scheduled_end) {
          const durationMs = new Date(task.scheduled_end).getTime() - start.getTime();
          nextScheduledEnd = new Date(nextStart.getTime() + durationMs).toISOString();
        }
      }
    }
  }

  const { data: nextTaskId, error } = await supabase.rpc("complete_task_with_recurrence", {
    p_task_id: id,
    p_next_due_at: nextDueAt,
    p_next_scheduled_start: nextScheduledStart,
    p_next_scheduled_end: nextScheduledEnd,
  });

  if (error) throw new Error(`Failed to complete task: ${error.message}`);
  return { nextTaskId: nextTaskId ?? null };
}

export async function reopenTask(id: string): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data: prev } = await supabase
    .from("tasks")
    .select("status")
    .eq("id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .single();

  if (!prev) throw new Error("Task not found.");

  const { error } = await supabase
    .from("tasks")
    .update({ status: "pending", completed_at: null })
    .eq("id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null);

  if (error) throw new Error(`Failed to reopen task: ${error.message}`);
  await logHistory(supabase, user.id, id, "reopened", { status: prev.status }, { status: "pending" });
}

export async function deferTask(id: string): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data: prev } = await supabase
    .from("tasks")
    .select("status, defer_count")
    .eq("id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .single();

  if (!prev) throw new Error("Task not found.");

  const nextDeferCount = prev.defer_count + 1;
  const { error } = await supabase
    .from("tasks")
    .update({ status: "deferred", completed_at: null, defer_count: nextDeferCount })
    .eq("id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null);

  if (error) throw new Error(`Failed to defer task: ${error.message}`);
  await logHistory(
    supabase,
    user.id,
    id,
    "deferred",
    { status: prev.status, defer_count: prev.defer_count },
    { status: "deferred", defer_count: nextDeferCount },
  );
}

export async function setTaskStatus(id: string, status: Exclude<TaskStatus, "completed">): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data: prev } = await supabase
    .from("tasks")
    .select("status")
    .eq("id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .single();

  if (!prev) throw new Error("Task not found.");

  const { error } = await supabase
    .from("tasks")
    .update({ status, completed_at: null })
    .eq("id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null);

  if (error) throw new Error(`Failed to update task status: ${error.message}`);
  const action = status === "cancelled" ? "cancelled" : "updated";
  await logHistory(supabase, user.id, id, action, { status: prev.status }, { status });
}

export async function softDeleteTask(id: string): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const { error } = await supabase
    .from("tasks")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null);

  if (error) throw new Error(`Failed to delete task: ${error.message}`);
  await logHistory(supabase, user.id, id, "deleted");
}

export async function restoreTask(id: string): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const { error } = await supabase
    .from("tasks")
    .update({ deleted_at: null })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(`Failed to restore task: ${error.message}`);
  await logHistory(supabase, user.id, id, "restored");
}
