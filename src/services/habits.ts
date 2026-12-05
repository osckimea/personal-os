import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/services/profile";
import { computeHabitStats, shiftIsoDate, type HabitStats } from "@/lib/habits";
import { localDateKey } from "@/lib/dates";
import type { Database, Json } from "@/types/database";
import type { HabitInput } from "@/features/goals/schemas";

export type HabitRow = Database["public"]["Tables"]["habits"]["Row"];
export type HabitLogRow = Database["public"]["Tables"]["habit_logs"]["Row"];

export type HabitWithStats = HabitRow & {
  stats: HabitStats;
};

export type WeeklySummary = {
  weekStart: string;
  weekEnd: string;
  tasksCompleted: number;
  tasksCreated: number;
  habitCheckIns: number;
  milestonesAchieved: number;
  overdueCount: number;
  deferredCount: number;
  bestStreak: number;
};

export async function listHabits(): Promise<HabitWithStats[]> {
  const user = await requireUser();
  const supabase = await createClient();
  const todayKey = localDateKey(new Date(), user.timezone);
  const sinceDate = shiftIsoDate(todayKey, -90);

  const [{ data: habits, error: hErr }, { data: logs, error: lErr }] = await Promise.all([
    supabase
      .from("habits")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("habit_logs")
      .select("*")
      .eq("user_id", user.id)
      .gte("log_date", sinceDate)
      .order("log_date", { ascending: false }),
  ]);

  if (hErr) throw new Error(`Failed to load habits: ${hErr.message}`);
  if (lErr) throw new Error(`Failed to load habit logs: ${lErr.message}`);

  const logsByHabit = new Map<string, HabitLogRow[]>();
  for (const log of logs ?? []) {
    const arr = logsByHabit.get(log.habit_id) ?? [];
    arr.push(log);
    logsByHabit.set(log.habit_id, arr);
  }

  return (habits ?? []).map((h) => ({
    ...h,
    stats: computeHabitStats(logsByHabit.get(h.id) ?? [], todayKey),
  }));
}

export async function createHabit(input: HabitInput): Promise<HabitRow> {
  const user = await requireUser();
  const supabase = await createClient();

  const frequency: Json = {
    cadence: input.cadence,
    targetPerWeek: input.targetPerWeek,
  };

  const { data, error } = await supabase
    .from("habits")
    .insert({
      user_id: user.id,
      title: input.title,
      category_id: input.categoryId,
      goal_id: input.goalId,
      frequency,
      is_active: true,
    })
    .select("*")
    .single();

  if (error) throw new Error(`Failed to create habit: ${error.message}`);
  return data;
}

export async function deleteHabit(id: string): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const { error } = await supabase
    .from("habits")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(`Failed to delete habit: ${error.message}`);
}

/** Toggles a habit log for a given YYYY-MM-DD date (done <-> removed, or sets status). */
export async function toggleHabitLog(
  habitId: string,
  logDate: string,
  status: "done" | "skipped" | "clear",
): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  if (status === "clear") {
    const { error } = await supabase
      .from("habit_logs")
      .delete()
      .eq("habit_id", habitId)
      .eq("log_date", logDate)
      .eq("user_id", user.id);
    if (error) throw new Error(`Failed to clear habit log: ${error.message}`);
    return;
  }

  const { error } = await supabase.from("habit_logs").upsert(
    {
      user_id: user.id,
      habit_id: habitId,
      log_date: logDate,
      status,
    },
    { onConflict: "habit_id,log_date" },
  );
  if (error) throw new Error(`Failed to log habit: ${error.message}`);
}

export async function getWeeklySummary(): Promise<WeeklySummary> {
  const user = await requireUser();
  const supabase = await createClient();
  const now = new Date();
  const todayKey = localDateKey(now, user.timezone);
  const weekStart = shiftIsoDate(todayKey, -6);
  const sevenDaysAgoIso = new Date(now.getTime() - 7 * 86_400_000).toISOString();

  const [
    { data: tasks },
    { data: milestones },
    habits,
  ] = await Promise.all([
    supabase
      .from("tasks")
      .select("status, due_at, created_at, completed_at")
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .is("parent_task_id", null),
    supabase
      .from("milestones")
      .select("completed_at")
      .eq("user_id", user.id)
      .gte("completed_at", sevenDaysAgoIso),
    listHabits(),
  ]);

  let tasksCompleted = 0;
  let tasksCreated = 0;
  let overdueCount = 0;
  let deferredCount = 0;

  for (const t of tasks ?? []) {
    if (t.completed_at && t.completed_at >= sevenDaysAgoIso) tasksCompleted += 1;
    if (t.created_at >= sevenDaysAgoIso) tasksCreated += 1;
    if (t.status === "deferred") deferredCount += 1;
    if (
      ["inbox", "pending", "in_progress", "waiting"].includes(t.status) &&
      t.due_at &&
      new Date(t.due_at).getTime() < now.getTime()
    ) {
      overdueCount += 1;
    }
  }

  let habitCheckIns = 0;
  let bestStreak = 0;
  for (const h of habits) {
    if (h.stats.currentStreak > bestStreak) bestStreak = h.stats.currentStreak;
    for (let i = 0; i < 7; i++) {
      const key = shiftIsoDate(todayKey, -i);
      if (h.stats.statusByDate[key] === "done") habitCheckIns += 1;
    }
  }

  return {
    weekStart,
    weekEnd: todayKey,
    tasksCompleted,
    tasksCreated,
    habitCheckIns,
    milestonesAchieved: (milestones ?? []).length,
    overdueCount,
    deferredCount,
    bestStreak,
  };
}
