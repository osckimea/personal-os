import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/services/profile";
import type { Database } from "@/types/database";
import type { CategoryInput } from "@/features/tasks/schemas";

export type CategoryRow = Database["public"]["Tables"]["categories"]["Row"];

export async function listCategories(): Promise<CategoryRow[]> {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("categories")
    .select("*")
    .eq("user_id", user.id)
    .order("position", { ascending: true })
    .order("name", { ascending: true });

  if (error) throw new Error(`Failed to load categories: ${error.message}`);
  return data ?? [];
}

export async function createCategory(input: CategoryInput): Promise<CategoryRow> {
  const user = await requireUser();
  const supabase = await createClient();

  const { count } = await supabase
    .from("categories")
    .select("*", { count: "exact", head: true })
    .eq("user_id", user.id);

  const { data, error } = await supabase
    .from("categories")
    .insert({
      user_id: user.id,
      name: input.name,
      color: input.color,
      is_default: false,
      position: count ?? 0,
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") throw new Error("A category with that name already exists.");
    throw new Error(`Failed to create category: ${error.message}`);
  }
  return data;
}

export async function updateCategory(id: string, input: CategoryInput): Promise<CategoryRow> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("categories")
    .update({ name: input.name, color: input.color })
    .eq("id", id)
    .eq("user_id", user.id)
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") throw new Error("A category with that name already exists.");
    throw new Error(`Failed to update category: ${error.message}`);
  }
  return data;
}

export async function deleteCategory(id: string): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const { error } = await supabase
    .from("categories")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) throw new Error(`Failed to delete category: ${error.message}`);
}
