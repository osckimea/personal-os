"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  addTaskToPlan,
  confirmDailyPlan,
  generateAndSaveDailyPlan,
  removePlanItem,
  reorderPlanItem,
  togglePlanItemPriority,
} from "@/services/planning";
import { setTaskStatus } from "@/services/tasks";
import type { ActionResult } from "@/features/inbox/actions";

function revalidateToday() {
  revalidatePath("/today");
  revalidatePath("/tasks");
}

export async function generateDailyPlanAction(
  planDate: string,
  force = false,
): Promise<ActionResult<{ planId?: string; requiresConfirmation?: boolean }>> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(planDate)) {
    return { ok: false, error: "Invalid plan date." };
  }
  try {
    const res = await generateAndSaveDailyPlan(planDate, { force });
    if (res.status === "requires_confirmation") {
      return { ok: true, data: { requiresConfirmation: true } };
    }
    revalidateToday();
    return { ok: true, data: { planId: res.planId }, message: "Daily plan prepared." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to generate plan." };
  }
}

export async function confirmDailyPlanAction(planId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(planId).success) return { ok: false, error: "Invalid plan." };
  try {
    await confirmDailyPlan(planId);
    revalidateToday();
    return { ok: true, message: "Plan confirmed. Have a focused day." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to confirm plan." };
  }
}

export async function togglePlanItemPriorityAction(planId: string, itemId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(planId).success || !z.uuid().safeParse(itemId).success) {
    return { ok: false, error: "Invalid item." };
  }
  try {
    await togglePlanItemPriority(planId, itemId);
    revalidateToday();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to update priority." };
  }
}

export async function reorderPlanItemAction(
  planId: string,
  itemId: string,
  direction: "up" | "down",
): Promise<ActionResult> {
  if (!z.uuid().safeParse(planId).success || !z.uuid().safeParse(itemId).success) {
    return { ok: false, error: "Invalid item." };
  }
  try {
    await reorderPlanItem(planId, itemId, direction);
    revalidateToday();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to reorder item." };
  }
}

export async function removePlanItemAction(planId: string, itemId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(planId).success || !z.uuid().safeParse(itemId).success) {
    return { ok: false, error: "Invalid item." };
  }
  try {
    await removePlanItem(planId, itemId);
    revalidateToday();
    return { ok: true, message: "Returned to planning pool." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to remove item." };
  }
}

export async function addTaskToPlanAction(planId: string, taskId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(planId).success || !z.uuid().safeParse(taskId).success) {
    return { ok: false, error: "Invalid task." };
  }
  try {
    await addTaskToPlan(planId, taskId);
    revalidateToday();
    return { ok: true, message: "Added to today's plan." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to add task." };
  }
}

export async function cancelTaskAction(taskId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(taskId).success) return { ok: false, error: "Invalid task." };
  try {
    await setTaskStatus(taskId, "cancelled");
    revalidateToday();
    return { ok: true, message: "Task cancelled." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to cancel task." };
  }
}
