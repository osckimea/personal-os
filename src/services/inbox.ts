import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/services/profile";
import type { Database, Json } from "@/types/database";
import type { InboxItemType } from "@/features/inbox/schemas";
import type { TaskInput } from "@/features/tasks/schemas";

export type InboxItemRow = Database["public"]["Tables"]["inbox_items"]["Row"];

export async function listInboxItems(filter: "unprocessed" | "history" | "all" = "all"): Promise<InboxItemRow[]> {
  const user = await requireUser();
  const supabase = await createClient();

  let query = supabase
    .from("inbox_items")
    .select("*")
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (filter === "unprocessed") {
    query = query.in("status", ["unprocessed", "processing", "needs_clarification"]);
  } else if (filter === "history") {
    query = query.in("status", ["processed", "archived"]);
  }

  const { data, error } = await query;
  if (error) throw new Error(`Failed to load inbox: ${error.message}`);
  return data ?? [];
}

export async function countUnprocessedInbox(): Promise<number> {
  const user = await requireUser();
  const supabase = await createClient();

  const { count, error } = await supabase
    .from("inbox_items")
    .select("*", { count: "exact", head: true })
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .in("status", ["unprocessed", "processing", "needs_clarification"]);

  if (error) return 0;
  return count ?? 0;
}

export async function captureInboxItem(content: string, itemType: InboxItemType = "unclassified"): Promise<InboxItemRow> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("inbox_items")
    .insert({
      user_id: user.id,
      content,
      item_type: itemType,
      status: "unprocessed",
    })
    .select("*")
    .single();

  if (error) throw new Error(`Failed to capture item: ${error.message}`);
  return data;
}

export async function classifyInboxItem(id: string, itemType: InboxItemType): Promise<InboxItemRow> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("inbox_items")
    .update({ item_type: itemType })
    .eq("id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .select("*")
    .single();

  if (error) throw new Error(`Failed to classify item: ${error.message}`);
  return data;
}

export async function archiveInboxItem(id: string): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const { error } = await supabase
    .from("inbox_items")
    .update({ status: "archived", processed_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null);

  if (error) throw new Error(`Failed to archive item: ${error.message}`);
}

export async function softDeleteInboxItem(id: string): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const { error } = await supabase
    .from("inbox_items")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null);

  if (error) throw new Error(`Failed to delete item: ${error.message}`);
}

export async function convertInboxItemToTask(inboxItemId: string, input: TaskInput): Promise<string> {
  await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("convert_inbox_item_to_task", {
    p_inbox_item_id: inboxItemId,
    p_title: input.title,
    p_description: input.description ?? undefined,
    p_category_id: input.categoryId ?? undefined,
    p_project_id: input.projectId ?? undefined,
    p_priority: input.priority,
    p_due_at: input.dueAt ?? undefined,
    p_estimated_minutes: input.estimatedMinutes ?? undefined,
    p_scheduling_type: input.schedulingType,
    p_scheduled_start: input.scheduledStart ?? undefined,
    p_scheduled_end: input.scheduledEnd ?? undefined,
    p_recurrence_rule: (input.recurrenceRule ?? undefined) as Json | undefined,
  });

  if (error) throw new Error(`Failed to convert inbox item: ${error.message}`);
  return data;
}

export async function convertInboxItemToNote(params: {
  inboxItemId: string;
  title?: string | null;
  content?: string;
  noteType?: "note" | "idea" | "reference";
  categoryId?: string | null;
}): Promise<string> {
  await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("convert_inbox_item_to_note", {
    p_inbox_item_id: params.inboxItemId,
    p_title: params.title ?? undefined,
    p_content: params.content ?? undefined,
    p_note_type: params.noteType ?? "note",
    p_category_id: params.categoryId ?? undefined,
  });

  if (error) throw new Error(`Failed to save note: ${error.message}`);
  return data;
}
