import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/services/profile";
import { generateDailyPlan } from "@/lib/planning/engine";
import { parsePlanningPreferences, toMinutesOfDay, type PlanningPreferences } from "@/lib/planning/preferences";
import { detectFixedConflicts } from "@/lib/planning/slots";
import type { FixedBlock, PlanningEvent, PlanningTask, ScheduleConflict } from "@/lib/planning/types";
import { localDateKey } from "@/lib/dates";
import type { Database, Json } from "@/types/database";

export type DailyPlanRow = Database["public"]["Tables"]["daily_plans"]["Row"];
export type DailyPlanItemRow = Database["public"]["Tables"]["daily_plan_items"]["Row"];
export type EventRow = Database["public"]["Tables"]["events"]["Row"];
export type TaskRow = Database["public"]["Tables"]["tasks"]["Row"];

export type HydratedPlanItem = DailyPlanItemRow & {
  task: TaskRow | null;
  event: EventRow | null;
};

export type DailyPlanView = {
  planDate: string;
  timezone: string;
  preferences: PlanningPreferences;
  plan: DailyPlanRow | null;
  items: HydratedPlanItem[];
  conflicts: ScheduleConflict[];
  unscheduledTasks: TaskRow[];
  unfinishedFromPrior: TaskRow[];
  totalWorkMinutes: number;
  scheduledMinutes: number;
};

const ACTIVE_TASK_STATUSES = ["inbox", "pending", "in_progress", "waiting", "deferred"] as const;

function toPlanningTask(row: TaskRow): PlanningTask {
  return {
    id: row.id,
    title: row.title,
    priority: row.priority as PlanningTask["priority"],
    status: row.status,
    dueAt: row.due_at,
    estimatedMinutes: row.estimated_minutes,
    schedulingType: row.scheduling_type as PlanningTask["schedulingType"],
    scheduledStart: row.scheduled_start,
    scheduledEnd: row.scheduled_end,
    projectId: row.project_id,
    deferCount: row.defer_count,
    hasRecurrence: row.recurrence_rule !== null,
    createdAt: row.created_at,
  };
}

function toPlanningEvent(row: EventRow): PlanningEvent {
  return {
    id: row.id,
    title: row.title,
    startAt: row.start_at,
    endAt: row.end_at,
    isAllDay: row.is_all_day,
  };
}

/** Generate a daily plan deterministically and save it atomically via RPC. */
export async function generateAndSaveDailyPlan(
  planDate: string,
  options: { force?: boolean } = {},
): Promise<{ status: "saved"; planId: string } | { status: "requires_confirmation" }> {
  const user = await requireUser();
  const supabase = await createClient();
  const preferences = parsePlanningPreferences(user.preferences);

  const [{ data: tasks, error: tErr }, { data: events, error: eErr }] = await Promise.all([
    supabase
      .from("tasks")
      .select("*")
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .is("parent_task_id", null)
      .in("status", [...ACTIVE_TASK_STATUSES]),
    supabase
      .from("events")
      .select("*")
      .eq("user_id", user.id)
      .is("deleted_at", null),
  ]);

  if (tErr) throw new Error(`Failed to load tasks for planning: ${tErr.message}`);
  if (eErr) throw new Error(`Failed to load events for planning: ${eErr.message}`);

  const generated = generateDailyPlan({
    planDate,
    timeZone: user.timezone,
    now: new Date(),
    preferences,
    tasks: (tasks ?? []).map(toPlanningTask),
    events: (events ?? []).map(toPlanningEvent),
  });

  const rpcItems: Json = generated.items.map((item) => ({
    task_id: item.taskId,
    event_id: item.eventId,
    position: item.position,
    scheduled_start: item.scheduledStart,
    scheduled_end: item.scheduledEnd,
    is_priority: item.isPriority,
    scheduling_reason: item.schedulingReason,
    status: "planned",
    origin: item.origin,
  }));

  const { data: planId, error } = await supabase.rpc("save_generated_daily_plan", {
    p_plan_date: planDate,
    p_summary: generated.summary,
    p_items: rpcItems,
    p_force: Boolean(options.force),
  });

  if (error) {
    if (error.message.includes("PLAN_REQUIRES_CONFIRMATION")) {
      return { status: "requires_confirmation" };
    }
    throw new Error(`Failed to save daily plan: ${error.message}`);
  }

  return { status: "saved", planId };
}

/**
 * Load today's daily plan view. Auto-generates an initial draft plan on the
 * first visit of the day when active tasks or events exist.
 */
export async function getDailyPlanView(
  planDateOverride?: string,
  options: { autoGenerate?: boolean } = {},
): Promise<DailyPlanView> {
  const user = await requireUser();
  const supabase = await createClient();
  const now = new Date();
  const planDate = planDateOverride ?? localDateKey(now, user.timezone);
  const preferences = parsePlanningPreferences(user.preferences);

  const [
    { data: existingPlan, error: pErr },
    { data: allTasks, error: tErr },
    { data: allEvents, error: eErr },
    { data: priorPlan },
  ] = await Promise.all([
    supabase
      .from("daily_plans")
      .select("*")
      .eq("user_id", user.id)
      .eq("plan_date", planDate)
      .neq("status", "superseded")
      .maybeSingle(),
    supabase
      .from("tasks")
      .select("*")
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .is("parent_task_id", null),
    supabase
      .from("events")
      .select("*")
      .eq("user_id", user.id)
      .is("deleted_at", null),
    supabase
      .from("daily_plans")
      .select("id")
      .eq("user_id", user.id)
      .lt("plan_date", planDate)
      .neq("status", "superseded")
      .order("plan_date", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (pErr) throw new Error(`Failed to load daily plan: ${pErr.message}`);
  if (tErr) throw new Error(`Failed to load tasks: ${tErr.message}`);
  if (eErr) throw new Error(`Failed to load events: ${eErr.message}`);

  const tasks = allTasks ?? [];
  const events = allEvents ?? [];
  const activeTasks = tasks.filter((t) =>
    (ACTIVE_TASK_STATUSES as readonly string[]).includes(t.status),
  );

  let plan = existingPlan;

  // Auto-generate initial draft if no plan exists for today yet and there is work to plan.
  if (!plan && options.autoGenerate !== false && (activeTasks.length > 0 || events.length > 0)) {
    const res = await generateAndSaveDailyPlan(planDate, { force: false });
    if (res.status === "saved") {
      const { data: reloaded } = await supabase
        .from("daily_plans")
        .select("*")
        .eq("id", res.planId)
        .single();
      plan = reloaded ?? null;
    }
  }

  let planItems: DailyPlanItemRow[] = [];
  if (plan) {
    const { data: rows, error: iErr } = await supabase
      .from("daily_plan_items")
      .select("*")
      .eq("plan_id", plan.id)
      .eq("user_id", user.id)
      .order("position", { ascending: true });
    if (iErr) throw new Error(`Failed to load plan items: ${iErr.message}`);
    planItems = rows ?? [];
  }

  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const eventById = new Map(events.map((e) => [e.id, e]));

  const items: HydratedPlanItem[] = planItems
    .map((item) => ({
      ...item,
      task: item.task_id ? taskById.get(item.task_id) ?? null : null,
      event: item.event_id ? eventById.get(item.event_id) ?? null : null,
    }))
    .filter((item) => item.task !== null || item.event !== null);

  const plannedTaskIds = new Set(items.map((i) => i.task_id).filter(Boolean) as string[]);

  // Detect any fixed conflicts among today's events and fixed tasks
  const fixedBlocks: FixedBlock[] = [];
  for (const ev of events) {
    if (ev.is_all_day) continue;
    const s = new Date(ev.start_at).getTime();
    const e = new Date(ev.end_at).getTime();
    if (localDateKey(new Date(s), user.timezone) === planDate) {
      fixedBlocks.push({ kind: "event", id: ev.id, title: ev.title, startMs: s, endMs: e });
    }
  }
  for (const t of activeTasks) {
    if (t.scheduling_type === "fixed" && t.scheduled_start) {
      const s = new Date(t.scheduled_start).getTime();
      if (localDateKey(new Date(s), user.timezone) === planDate) {
        const dur = (t.estimated_minutes ?? preferences.defaultTaskMinutes) * 60_000;
        const e = t.scheduled_end ? new Date(t.scheduled_end).getTime() : s + dur;
        fixedBlocks.push({ kind: "task", id: t.id, title: t.title, startMs: s, endMs: Math.max(e, s + 60_000) });
      }
    }
  }
  const conflicts = detectFixedConflicts(fixedBlocks);

  // Yesterday's unfinished tasks: in prior plan, still open, not already in today's plan
  let unfinishedFromPrior: TaskRow[] = [];
  if (priorPlan) {
    const { data: priorItems } = await supabase
      .from("daily_plan_items")
      .select("task_id")
      .eq("plan_id", priorPlan.id)
      .eq("user_id", user.id)
      .not("task_id", "is", null);

    unfinishedFromPrior = (priorItems ?? [])
      .map((pi) => (pi.task_id ? taskById.get(pi.task_id) : undefined))
      .filter(
        (t): t is TaskRow =>
          Boolean(t) &&
          t!.status !== "completed" &&
          t!.status !== "cancelled" &&
          !plannedTaskIds.has(t!.id),
      );
  }

  const unscheduledTasks = activeTasks.filter((t) => !plannedTaskIds.has(t.id));

  const totalWorkMinutes = Math.max(
    60,
    toMinutesOfDay(preferences.dayEnd) - toMinutesOfDay(preferences.dayStart),
  );
  const scheduledMinutes = items.reduce((sum, item) => {
    if (item.scheduled_start && item.scheduled_end) {
      const diff = Math.round(
        (new Date(item.scheduled_end).getTime() - new Date(item.scheduled_start).getTime()) / 60_000,
      );
      return sum + Math.max(0, diff);
    }
    return sum + (item.task?.estimated_minutes ?? preferences.defaultTaskMinutes);
  }, 0);

  return {
    planDate,
    timezone: user.timezone,
    preferences,
    plan,
    items,
    conflicts,
    unscheduledTasks,
    unfinishedFromPrior,
    totalWorkMinutes,
    scheduledMinutes,
  };
}

export async function confirmDailyPlan(planId: string): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const { error } = await supabase
    .from("daily_plans")
    .update({ status: "confirmed", confirmed_at: new Date().toISOString() })
    .eq("id", planId)
    .eq("user_id", user.id);

  if (error) throw new Error(`Failed to confirm plan: ${error.message}`);
}

export async function togglePlanItemPriority(planId: string, itemId: string): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data: item, error: fErr } = await supabase
    .from("daily_plan_items")
    .select("is_priority")
    .eq("id", itemId)
    .eq("plan_id", planId)
    .eq("user_id", user.id)
    .single();
  if (fErr || !item) throw new Error("Plan item not found.");

  const [{ error: iErr }, { error: pErr }] = await Promise.all([
    supabase
      .from("daily_plan_items")
      .update({ is_priority: !item.is_priority, user_modified: true })
      .eq("id", itemId)
      .eq("user_id", user.id),
    supabase
      .from("daily_plans")
      .update({ is_user_edited: true })
      .eq("id", planId)
      .eq("user_id", user.id),
  ]);
  if (iErr || pErr) throw new Error("Failed to update priority.");
}

export async function reorderPlanItem(
  planId: string,
  itemId: string,
  direction: "up" | "down",
): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data: items, error } = await supabase
    .from("daily_plan_items")
    .select("id, position")
    .eq("plan_id", planId)
    .eq("user_id", user.id)
    .order("position", { ascending: true });

  if (error || !items) throw new Error("Failed to load plan items.");
  const idx = items.findIndex((i) => i.id === itemId);
  const swapIdx = direction === "up" ? idx - 1 : idx + 1;
  if (idx === -1 || swapIdx < 0 || swapIdx >= items.length) return;

  const a = items[idx];
  const b = items[swapIdx];

  await Promise.all([
    supabase
      .from("daily_plan_items")
      .update({ position: b.position, user_modified: true })
      .eq("id", a.id)
      .eq("user_id", user.id),
    supabase
      .from("daily_plan_items")
      .update({ position: a.position, user_modified: true })
      .eq("id", b.id)
      .eq("user_id", user.id),
    supabase
      .from("daily_plans")
      .update({ is_user_edited: true })
      .eq("id", planId)
      .eq("user_id", user.id),
  ]);
}

export async function removePlanItem(planId: string, itemId: string): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const [{ error: dErr }, { error: pErr }] = await Promise.all([
    supabase
      .from("daily_plan_items")
      .delete()
      .eq("id", itemId)
      .eq("plan_id", planId)
      .eq("user_id", user.id),
    supabase
      .from("daily_plans")
      .update({ is_user_edited: true })
      .eq("id", planId)
      .eq("user_id", user.id),
  ]);
  if (dErr || pErr) throw new Error("Failed to remove item from plan.");
}

export async function addTaskToPlan(planId: string, taskId: string): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data: existing } = await supabase
    .from("daily_plan_items")
    .select("position")
    .eq("plan_id", planId)
    .eq("user_id", user.id)
    .order("position", { ascending: false })
    .limit(1);

  const nextPos = existing?.[0] ? existing[0].position + 1 : 0;

  const { error: iErr } = await supabase.from("daily_plan_items").insert({
    user_id: user.id,
    plan_id: planId,
    task_id: taskId,
    position: nextPos,
    is_priority: false,
    scheduling_reason: "Added manually",
    status: "planned",
    origin: "user",
    user_modified: true,
  });

  if (iErr) {
    if (iErr.code === "23505") return; // already in plan
    throw new Error(`Failed to add task to plan: ${iErr.message}`);
  }

  await supabase
    .from("daily_plans")
    .update({ is_user_edited: true })
    .eq("id", planId)
    .eq("user_id", user.id);
}
