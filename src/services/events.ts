import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/services/profile";
import type { Database } from "@/types/database";
import type { EventInput } from "@/features/calendar/schemas";

export type EventRow = Database["public"]["Tables"]["events"]["Row"];
export type IntegrationStatusRow = Pick<
  Database["public"]["Tables"]["integrations"]["Row"],
  "id" | "provider" | "external_account_id" | "sync_status" | "last_synced_at"
>;

export async function listEvents(range?: { fromIso?: string; toIso?: string }): Promise<EventRow[]> {
  const user = await requireUser();
  const supabase = await createClient();

  let query = supabase
    .from("events")
    .select("*")
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .order("start_at", { ascending: true });

  if (range?.fromIso) query = query.gte("end_at", range.fromIso);
  if (range?.toIso) query = query.lte("start_at", range.toIso);

  const { data, error } = await query;
  if (error) throw new Error(`Failed to load events: ${error.message}`);
  return data ?? [];
}

export async function createEvent(input: EventInput): Promise<EventRow> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("events")
    .insert({
      user_id: user.id,
      title: input.title,
      description: input.description,
      location: input.location,
      start_at: input.startAt,
      end_at: input.endAt,
      is_all_day: input.isAllDay,
      category_id: input.categoryId,
      source: "local",
      origin: "user",
    })
    .select("*")
    .single();

  if (error) throw new Error(`Failed to create event: ${error.message}`);
  return data;
}

export async function updateEvent(id: string, input: EventInput): Promise<EventRow> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("events")
    .update({
      title: input.title,
      description: input.description,
      location: input.location,
      start_at: input.startAt,
      end_at: input.endAt,
      is_all_day: input.isAllDay,
      category_id: input.categoryId,
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .eq("source", "local")
    .is("deleted_at", null)
    .select("*")
    .single();

  if (error) throw new Error(`Failed to update event: ${error.message}`);
  return data;
}

export async function softDeleteEvent(id: string): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const { error } = await supabase
    .from("events")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .eq("source", "local")
    .is("deleted_at", null);

  if (error) throw new Error(`Failed to delete event: ${error.message}`);
}

export async function getGoogleCalendarIntegration(): Promise<IntegrationStatusRow | null> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("integrations")
    .select("id, provider, external_account_id, sync_status, last_synced_at")
    .eq("user_id", user.id)
    .eq("provider", "google_calendar")
    .maybeSingle();

  if (error) return null;
  return data;
}
