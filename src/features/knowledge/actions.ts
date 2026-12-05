"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createNote, softDeleteNote, updateNote } from "@/services/notes";
import { noteInputSchema, type NoteInput } from "./schemas";
import type { ActionResult } from "@/features/inbox/actions";

function revalidateKnowledge() {
  revalidatePath("/knowledge");
  revalidatePath("/inbox");
}

export async function createNoteAction(raw: NoteInput): Promise<ActionResult<{ id: string }>> {
  const parsed = noteInputSchema.safeParse(raw);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    return { ok: false, error: Object.values(flat.fieldErrors).flat()[0] ?? "Check note details." };
  }
  try {
    const row = await createNote(parsed.data);
    revalidateKnowledge();
    return { ok: true, data: { id: row.id }, message: "Saved to Knowledge." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to save note." };
  }
}

export async function updateNoteAction(id: string, raw: NoteInput): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid note." };
  const parsed = noteInputSchema.safeParse(raw);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    return { ok: false, error: Object.values(flat.fieldErrors).flat()[0] ?? "Check note details." };
  }
  try {
    await updateNote(id, parsed.data);
    revalidateKnowledge();
    return { ok: true, message: "Note updated." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to update note." };
  }
}

export async function deleteNoteAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid note." };
  try {
    await softDeleteNote(id);
    revalidateKnowledge();
    return { ok: true, message: "Removed from Knowledge." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to delete note." };
  }
}
