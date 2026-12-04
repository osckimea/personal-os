"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  analyzeInboxItemWithAI,
  approveAssistantActions,
  breakdownTaskWithAI,
  clearAIMessages,
  generateDailyBriefingWithAI,
  rejectAssistantActions,
  sendAssistantMessage,
  type AIMessageRow,
} from "@/services/ai";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/services/profile";
import type { DailyBriefing, InboxAnalysis, TaskBreakdown } from "@/lib/ai/schemas";
import type { ActionResult } from "@/features/inbox/actions";

function revalidateAll() {
  revalidatePath("/today");
  revalidatePath("/inbox");
  revalidatePath("/tasks");
  revalidatePath("/knowledge");
  revalidatePath("/", "layout");
}

export async function analyzeInboxItemAction(
  inboxItemId: string,
): Promise<ActionResult<InboxAnalysis>> {
  if (!z.uuid().safeParse(inboxItemId).success) return { ok: false, error: "Invalid inbox item." };
  try {
    const analysis = await analyzeInboxItemWithAI(inboxItemId);
    revalidateAll();
    return { ok: true, data: analysis, message: "AI analysis ready for review." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "AI analysis failed." };
  }
}

export async function breakdownTaskAction(taskId: string): Promise<ActionResult<TaskBreakdown>> {
  if (!z.uuid().safeParse(taskId).success) return { ok: false, error: "Invalid task." };
  try {
    const breakdown = await breakdownTaskWithAI(taskId);
    return { ok: true, data: breakdown };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to generate subtasks." };
  }
}

export async function saveAISubtasksAction(
  parentTaskId: string,
  subtasks: Array<{ title: string; estimatedMinutes?: number | null }>,
): Promise<ActionResult> {
  if (!z.uuid().safeParse(parentTaskId).success) return { ok: false, error: "Invalid task." };
  const cleaned = subtasks
    .map((s) => ({ title: s.title.trim(), estimatedMinutes: s.estimatedMinutes ?? null }))
    .filter((s) => s.title.length > 0)
    .slice(0, 10);
  if (cleaned.length === 0) return { ok: false, error: "Select at least one subtask." };

  try {
    const user = await requireUser();
    const supabase = await createClient();

    const { error } = await supabase.from("tasks").insert(
      cleaned.map((s) => ({
        user_id: user.id,
        parent_task_id: parentTaskId,
        title: s.title,
        priority: "normal",
        status: "pending",
        estimated_minutes: s.estimatedMinutes,
        scheduling_type: "flexible",
        origin: "ai",
      })),
    );

    if (error) throw new Error(error.message);
    revalidateAll();
    return { ok: true, message: `Added ${cleaned.length} subtask${cleaned.length === 1 ? "" : "s"}.` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to save subtasks." };
  }
}

export async function generateDailyBriefingAction(): Promise<ActionResult<DailyBriefing>> {
  try {
    const briefing = await generateDailyBriefingWithAI();
    return { ok: true, data: briefing };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to generate briefing." };
  }
}

export async function sendAssistantMessageAction(
  message: string,
): Promise<ActionResult<AIMessageRow>> {
  const trimmed = message.trim();
  if (!trimmed || trimmed.length > 4000) {
    return { ok: false, error: "Write a message (up to 4,000 characters)." };
  }
  try {
    const saved = await sendAssistantMessage(trimmed);
    revalidatePath("/", "layout");
    return { ok: true, data: saved };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Assistant request failed." };
  }
}

export async function approveAssistantActionsAction(
  messageId: string,
): Promise<ActionResult<{ summary: string[] }>> {
  if (!z.uuid().safeParse(messageId).success) return { ok: false, error: "Invalid message." };
  try {
    const summary = await approveAssistantActions(messageId);
    revalidateAll();
    return { ok: true, data: { summary }, message: summary.join(" · ") || "Approved." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to apply actions." };
  }
}

export async function rejectAssistantActionsAction(messageId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(messageId).success) return { ok: false, error: "Invalid message." };
  try {
    await rejectAssistantActions(messageId);
    revalidatePath("/", "layout");
    return { ok: true, message: "Dismissed." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to dismiss actions." };
  }
}

export async function clearAssistantHistoryAction(): Promise<ActionResult> {
  try {
    await clearAIMessages();
    revalidatePath("/", "layout");
    return { ok: true, message: "Conversation cleared." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to clear history." };
  }
}
