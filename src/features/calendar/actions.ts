"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createEvent, softDeleteEvent, updateEvent } from "@/services/events";
import {
  createReminder,
  deleteReminder,
  dismissReminder,
  snoozeReminder,
} from "@/services/reminders";
import { requireUser } from "@/services/profile";
import { disconnectGoogleCalendar, syncGoogleCalendarForUser } from "@/lib/google/calendar";
import type { SnoozePreset } from "@/lib/notifications/snooze";
import { eventInputSchema, reminderInputSchema, type EventInput, type ReminderInput } from "./schemas";
import type { ActionResult } from "@/features/inbox/actions";

function revalidateCalendar() {
  revalidatePath("/calendar");
  revalidatePath("/today");
  revalidatePath("/tasks");
  revalidatePath("/", "layout");
}

export async function createEventAction(raw: EventInput): Promise<ActionResult<{ id: string }>> {
  const parsed = eventInputSchema.safeParse(raw);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    const first = Object.values(flat.fieldErrors).flat()[0] ?? "Check the event details.";
    return { ok: false, error: first, fieldErrors: flat.fieldErrors };
  }
  try {
    const row = await createEvent(parsed.data);
    revalidateCalendar();
    return { ok: true, data: { id: row.id }, message: "Event added." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to create event." };
  }
}

export async function updateEventAction(id: string, raw: EventInput): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid event." };
  const parsed = eventInputSchema.safeParse(raw);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    return { ok: false, error: Object.values(flat.fieldErrors).flat()[0] ?? "Check the event details." };
  }
  try {
    await updateEvent(id, parsed.data);
    revalidateCalendar();
    return { ok: true, message: "Event updated." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to update event." };
  }
}

export async function deleteEventAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid event." };
  try {
    await softDeleteEvent(id);
    revalidateCalendar();
    return { ok: true, message: "Event removed." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to delete event." };
  }
}

export async function createReminderAction(raw: ReminderInput): Promise<ActionResult<{ id: string }>> {
  const parsed = reminderInputSchema.safeParse(raw);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    return { ok: false, error: Object.values(flat.fieldErrors).flat()[0] ?? "Check the reminder details." };
  }
  try {
    const row = await createReminder(parsed.data);
    revalidateCalendar();
    return { ok: true, data: { id: row.id }, message: "Reminder scheduled." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to schedule reminder." };
  }
}

export async function dismissReminderAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid reminder." };
  try {
    await dismissReminder(id);
    revalidateCalendar();
    return { ok: true, message: "Reminder dismissed." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to dismiss reminder." };
  }
}

export async function snoozeReminderAction(id: string, preset: SnoozePreset): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid reminder." };
  try {
    await snoozeReminder(id, preset);
    revalidateCalendar();
    return { ok: true, message: "Reminder snoozed." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to snooze reminder." };
  }
}

export async function deleteReminderAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid reminder." };
  try {
    await deleteReminder(id);
    revalidateCalendar();
    return { ok: true, message: "Reminder deleted." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to delete reminder." };
  }
}

export async function syncGoogleCalendarAction(): Promise<ActionResult<{ synced: number }>> {
  try {
    const user = await requireUser();
    const res = await syncGoogleCalendarForUser(user.id);
    revalidateCalendar();
    return { ok: true, data: res, message: `Synced ${res.synced} calendar event${res.synced === 1 ? "" : "s"}.` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Google Calendar sync failed." };
  }
}

export async function disconnectGoogleCalendarAction(): Promise<ActionResult> {
  try {
    const user = await requireUser();
    await disconnectGoogleCalendar(user.id);
    revalidateCalendar();
    return { ok: true, message: "Google Calendar disconnected." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to disconnect." };
  }
}
