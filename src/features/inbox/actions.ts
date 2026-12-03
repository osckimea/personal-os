"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  archiveInboxItem,
  captureInboxItem,
  classifyInboxItem,
  convertInboxItemToNote,
  convertInboxItemToTask,
  softDeleteInboxItem,
} from "@/services/inbox";
import {
  captureInboxSchema,
  classifyInboxSchema,
  convertInboxToNoteSchema,
  type InboxItemType,
} from "./schemas";
import { taskInputSchema, type TaskInput } from "@/features/tasks/schemas";

export type ActionResult<T = undefined> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

function revalidateAll() {
  revalidatePath("/inbox");
  revalidatePath("/tasks");
  revalidatePath("/today");
  revalidatePath("/knowledge");
  revalidatePath("/", "layout");
}

export async function captureAction(content: string, itemType: InboxItemType = "unclassified"): Promise<ActionResult<{ id: string }>> {
  const parsed = captureInboxSchema.safeParse({ content, itemType });
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    return { ok: false, error: flat.fieldErrors.content?.[0] ?? "Invalid input." };
  }
  try {
    const row = await captureInboxItem(parsed.data.content, parsed.data.itemType);
    revalidateAll();
    return { ok: true, data: { id: row.id }, message: "Captured to Inbox." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to capture item." };
  }
}

export async function classifyInboxAction(id: string, itemType: InboxItemType): Promise<ActionResult> {
  const parsed = classifyInboxSchema.safeParse({ id, itemType });
  if (!parsed.success) return { ok: false, error: "Invalid classification." };
  try {
    await classifyInboxItem(parsed.data.id, parsed.data.itemType);
    revalidateAll();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to classify item." };
  }
}

export async function archiveInboxAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid item." };
  try {
    await archiveInboxItem(id);
    revalidateAll();
    return { ok: true, message: "Archived." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to archive item." };
  }
}

export async function deleteInboxAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid item." };
  try {
    await softDeleteInboxItem(id);
    revalidateAll();
    return { ok: true, message: "Removed from Inbox." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to remove item." };
  }
}

export async function convertInboxToTaskAction(
  inboxItemId: string,
  rawTask: TaskInput,
): Promise<ActionResult<{ taskId: string }>> {
  if (!z.uuid().safeParse(inboxItemId).success) return { ok: false, error: "Invalid inbox item." };
  const parsed = taskInputSchema.safeParse(rawTask);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    const first = Object.values(flat.fieldErrors).flat()[0] ?? "Check the task fields.";
    return { ok: false, error: first, fieldErrors: flat.fieldErrors };
  }
  try {
    const taskId = await convertInboxItemToTask(inboxItemId, parsed.data);
    revalidateAll();
    return { ok: true, data: { taskId }, message: "Converted to task." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to convert item." };
  }
}

export async function convertInboxToNoteAction(raw: {
  inboxItemId: string;
  title?: string | null;
  content?: string;
  noteType?: "note" | "idea" | "reference";
  categoryId?: string | null;
}): Promise<ActionResult<{ noteId: string }>> {
  const parsed = convertInboxToNoteSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Invalid note details." };
  try {
    const noteId = await convertInboxItemToNote(parsed.data);
    revalidateAll();
    return {
      ok: true,
      data: { noteId },
      message: parsed.data.noteType === "idea" ? "Saved as idea." : "Saved as note.",
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to save note." };
  }
}
