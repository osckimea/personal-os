import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/services/profile";
import type { Database } from "@/types/database";
import type { GoalInput } from "@/features/goals/schemas";

export type GoalRow = Database["public"]["Tables"]["goals"]["Row"];
export type MilestoneRow = Database["public"]["Tables"]["milestones"]["Row"];

export type GoalWithMilestones = GoalRow & {
  milestones: MilestoneRow[];
};

export async function listGoals(): Promise<GoalWithMilestones[]> {
  const user = await requireUser();
  const supabase = await createClient();

  const [{ data: goals, error: gErr }, { data: milestones, error: mErr }] = await Promise.all([
    supabase
      .from("goals")
      .select("*")
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .order("created_at", { ascending: false }),
    supabase
      .from("milestones")
      .select("*")
      .eq("user_id", user.id)
      .order("position", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  if (gErr) throw new Error(`Failed to load goals: ${gErr.message}`);
  if (mErr) throw new Error(`Failed to load milestones: ${mErr.message}`);

  const byGoal = new Map<string, MilestoneRow[]>();
  for (const m of milestones ?? []) {
    const arr = byGoal.get(m.goal_id) ?? [];
    arr.push(m);
    byGoal.set(m.goal_id, arr);
  }

  return (goals ?? []).map((g) => ({
    ...g,
    milestones: byGoal.get(g.id) ?? [],
  }));
}

export async function createGoal(input: GoalInput): Promise<GoalRow> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("goals")
    .insert({
      user_id: user.id,
      title: input.title,
      description: input.description,
      category_id: input.categoryId,
      status: input.status,
      target_date: input.targetDate,
      origin: "user",
    })
    .select("*")
    .single();

  if (error) throw new Error(`Failed to create goal: ${error.message}`);
  return data;
}

export async function updateGoal(id: string, input: GoalInput): Promise<GoalRow> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("goals")
    .update({
      title: input.title,
      description: input.description,
      category_id: input.categoryId,
      status: input.status,
      target_date: input.targetDate,
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .select("*")
    .single();

  if (error) throw new Error(`Failed to update goal: ${error.message}`);
  return data;
}

export async function softDeleteGoal(id: string): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const { error } = await supabase
    .from("goals")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null);

  if (error) throw new Error(`Failed to delete goal: ${error.message}`);
}

export async function createMilestone(goalId: string, title: string, targetDate?: string | null): Promise<MilestoneRow> {
  const user = await requireUser();
  const supabase = await createClient();

  const { count } = await supabase
    .from("milestones")
    .select("*", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("goal_id", goalId);

  const { data, error } = await supabase
    .from("milestones")
    .insert({
      user_id: user.id,
      goal_id: goalId,
      title,
      target_date: targetDate ?? null,
      position: count ?? 0,
    })
    .select("*")
    .single();

  if (error) throw new Error(`Failed to add milestone: ${error.message}`);
  return data;
}

export async function toggleMilestone(id: string, completed: boolean): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const { error } = await supabase
    .from("milestones")
    .update({ completed_at: completed ? null : new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(`Failed to update milestone: ${error.message}`);
}

export async function deleteMilestone(id: string): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const { error } = await supabase
    .from("milestones")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(`Failed to delete milestone: ${error.message}`);
}
