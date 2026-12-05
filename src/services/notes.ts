import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/services/profile";
import type { Database } from "@/types/database";
import type { NoteInput } from "@/features/knowledge/schemas";

export type NoteRow = Database["public"]["Tables"]["notes"]["Row"];

export async function listNotes(): Promise<NoteRow[]> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("notes")
    .select("*")
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false });

  if (error) throw new Error(`Failed to load notes: ${error.message}`);
  return data ?? [];
}

export async function createNote(input: NoteInput): Promise<NoteRow> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("notes")
    .insert({
      user_id: user.id,
      title: input.title,
      content: input.content,
      note_type: input.noteType,
      url: input.url,
      category_id: input.categoryId,
      origin: "user",
    })
    .select("*")
    .single();

  if (error) throw new Error(`Failed to save note: ${error.message}`);
  return data;
}

export async function updateNote(id: string, input: NoteInput): Promise<NoteRow> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("notes")
    .update({
      title: input.title,
      content: input.content,
      note_type: input.noteType,
      url: input.url,
      category_id: input.categoryId,
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .select("*")
    .single();

  if (error) throw new Error(`Failed to update note: ${error.message}`);
  return data;
}

export async function softDeleteNote(id: string): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const { error } = await supabase
    .from("notes")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null);

  if (error) throw new Error(`Failed to delete note: ${error.message}`);
}
