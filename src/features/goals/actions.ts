"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  createGoal,
  createMilestone,
  deleteMilestone,
  softDeleteGoal,
  toggleMilestone,
  updateGoal,
} from "@/services/goals";
import { createHabit, deleteHabit, toggleHabitLog } from "@/services/habits";
import { createNote } from "@/services/notes";
import {
  goalInputSchema,
  habitInputSchema,
  milestoneInputSchema,
  weeklyReflectionSchema,
  type GoalInput,
  type HabitInput,
  type WeeklyReflectionInput,
} from "./schemas";
import type { ActionResult } from "@/features/inbox/actions";

function revalidateGoals() {
  revalidatePath("/goals");
  revalidatePath("/knowledge");
  revalidatePath("/today");
}

export async function createGoalAction(raw: GoalInput): Promise<ActionResult<{ id: string }>> {
  const parsed = goalInputSchema.safeParse(raw);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    return { ok: false, error: Object.values(flat.fieldErrors).flat()[0] ?? "Check goal details." };
  }
  try {
    const row = await createGoal(parsed.data);
    revalidateGoals();
    return { ok: true, data: { id: row.id }, message: "Goal created." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to create goal." };
  }
}

export async function updateGoalAction(id: string, raw: GoalInput): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid goal." };
  const parsed = goalInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Check goal details." };
  try {
    await updateGoal(id, parsed.data);
    revalidateGoals();
    return { ok: true, message: "Goal updated." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to update goal." };
  }
}

export async function deleteGoalAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid goal." };
  try {
    await softDeleteGoal(id);
    revalidateGoals();
    return { ok: true, message: "Goal deleted." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to delete goal." };
  }
}

export async function createMilestoneAction(goalId: string, title: string): Promise<ActionResult> {
  const parsed = milestoneInputSchema.safeParse({ goalId, title });
  if (!parsed.success) return { ok: false, error: "Enter a milestone title." };
  try {
    await createMilestone(parsed.data.goalId, parsed.data.title, parsed.data.targetDate);
    revalidateGoals();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to add milestone." };
  }
}

export async function toggleMilestoneAction(id: string, currentlyCompleted: boolean): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid milestone." };
  try {
    await toggleMilestone(id, currentlyCompleted);
    revalidateGoals();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to update milestone." };
  }
}

export async function deleteMilestoneAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid milestone." };
  try {
    await deleteMilestone(id);
    revalidateGoals();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to delete milestone." };
  }
}

export async function createHabitAction(raw: HabitInput): Promise<ActionResult<{ id: string }>> {
  const parsed = habitInputSchema.safeParse(raw);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    return { ok: false, error: Object.values(flat.fieldErrors).flat()[0] ?? "Check habit details." };
  }
  try {
    const row = await createHabit(parsed.data);
    revalidateGoals();
    return { ok: true, data: { id: row.id }, message: "Habit created." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to create habit." };
  }
}

export async function deleteHabitAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid habit." };
  try {
    await deleteHabit(id);
    revalidateGoals();
    return { ok: true, message: "Habit removed." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to delete habit." };
  }
}

export async function toggleHabitLogAction(
  habitId: string,
  logDate: string,
  status: "done" | "skipped" | "clear",
): Promise<ActionResult> {
  if (!z.uuid().safeParse(habitId).success || !/^\d{4}-\d{2}-\d{2}$/.test(logDate)) {
    return { ok: false, error: "Invalid habit check-in." };
  }
  try {
    await toggleHabitLog(habitId, logDate, status);
    revalidateGoals();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to update habit log." };
  }
}

export async function saveWeeklyReflectionAction(raw: WeeklyReflectionInput): Promise<ActionResult> {
  const parsed = weeklyReflectionSchema.safeParse(raw);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    return { ok: false, error: Object.values(flat.fieldErrors).flat()[0] ?? "Check reflection fields." };
  }
  const { weekOf, wins, challenges, nextFocus } = parsed.data;
  const content = [
    `## Wins & Progress\n${wins}`,
    challenges ? `## Challenges\n${challenges}` : null,
    nextFocus ? `## Focus for Next Week\n${nextFocus}` : null,
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    await createNote({
      title: `Weekly Reflection — ${weekOf}`,
      content,
      noteType: "note",
      url: null,
      categoryId: null,
    });
    revalidateGoals();
    return { ok: true, message: "Weekly reflection saved to Knowledge." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to save reflection." };
  }
}
