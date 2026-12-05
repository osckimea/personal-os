import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/services/profile";
import { computeSnoozeIso, type SnoozePreset } from "@/lib/notifications/snooze";
import type { Database } from "@/types/database";
import type { ReminderInput } from "@/features/calendar/schemas";

export type ReminderRow = Database["public"]["Tables"]["reminders"]["Row"];

export async function listReminders(): Promise<ReminderRow[]> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("reminders")
    .select("*")
    .eq("user_id", user.id)
    .in("status", ["scheduled", "sending", "sent"])
    .order("remind_at", { ascending: true })
    .limit(50);

  if (error) throw new Error(`Failed to load reminders: ${error.message}`);
  return data ?? [];
}

export async function createReminder(input: ReminderInput): Promise<ReminderRow> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("reminders")
    .insert({
      user_id: user.id,
      title: input.title,
      remind_at: input.remindAt,
      reminder_type: input.reminderType,
      task_id: input.taskId,
      event_id: input.eventId,
      status: "scheduled",
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new Error("An active reminder of this type already exists for that task.");
    }
    throw new Error(`Failed to create reminder: ${error.message}`);
  }
  return data;
}

export async function dismissReminder(id: string): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const { error } = await supabase
    .from("reminders")
    .update({ status: "dismissed" })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(`Failed to dismiss reminder: ${error.message}`);
}

export async function snoozeReminder(id: string, preset: SnoozePreset): Promise<string> {
  const user = await requireUser();
  const supabase = await createClient();
  const nextIso = computeSnoozeIso(preset, user.timezone, new Date());

  const { error } = await supabase
    .from("reminders")
    .update({ remind_at: nextIso, status: "scheduled", sent_at: null })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(`Failed to snooze reminder: ${error.message}`);
  return nextIso;
}

export async function deleteReminder(id: string): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const { error } = await supabase
    .from("reminders")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(`Failed to delete reminder: ${error.message}`);
}
