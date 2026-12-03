import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/services/profile";
import type { Database } from "@/types/database";
import type { ProjectInput, ProjectStatus } from "@/features/tasks/schemas";

export type ProjectRow = Database["public"]["Tables"]["projects"]["Row"];

export type ProjectWithStats = ProjectRow & {
  totalTasks: number;
  completedTasks: number;
};

export async function listProjects(): Promise<ProjectWithStats[]> {
  const user = await requireUser();
  const supabase = await createClient();

  const [{ data: projects, error: pErr }, { data: tasks, error: tErr }] = await Promise.all([
    supabase
      .from("projects")
      .select("*")
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .order("created_at", { ascending: false }),
    supabase
      .from("tasks")
      .select("project_id, status")
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .is("parent_task_id", null)
      .not("project_id", "is", null),
  ]);

  if (pErr) throw new Error(`Failed to load projects: ${pErr.message}`);
  if (tErr) throw new Error(`Failed to load project task counts: ${tErr.message}`);

  const stats = new Map<string, { total: number; completed: number }>();
  for (const t of tasks ?? []) {
    if (!t.project_id || t.status === "cancelled") continue;
    const cur = stats.get(t.project_id) ?? { total: 0, completed: 0 };
    cur.total += 1;
    if (t.status === "completed") cur.completed += 1;
    stats.set(t.project_id, cur);
  }

  return (projects ?? []).map((p) => {
    const s = stats.get(p.id) ?? { total: 0, completed: 0 };
    return { ...p, totalTasks: s.total, completedTasks: s.completed };
  });
}

export async function createProject(input: ProjectInput): Promise<ProjectRow> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("projects")
    .insert({
      user_id: user.id,
      name: input.name,
      description: input.description,
      category_id: input.categoryId,
      status: input.status,
      target_date: input.targetDate,
    })
    .select("*")
    .single();

  if (error) throw new Error(`Failed to create project: ${error.message}`);
  return data;
}

export async function updateProject(id: string, input: Partial<ProjectInput> & { status?: ProjectStatus }): Promise<ProjectRow> {
  const user = await requireUser();
  const supabase = await createClient();

  const patch: Database["public"]["Tables"]["projects"]["Update"] = {};
  if (input.name !== undefined) patch.name = input.name;
  if (input.description !== undefined) patch.description = input.description;
  if (input.categoryId !== undefined) patch.category_id = input.categoryId;
  if (input.status !== undefined) patch.status = input.status;
  if (input.targetDate !== undefined) patch.target_date = input.targetDate;

  const { data, error } = await supabase
    .from("projects")
    .update(patch)
    .eq("id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .select("*")
    .single();

  if (error) throw new Error(`Failed to update project: ${error.message}`);
  return data;
}

export async function deleteProject(id: string): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const { error } = await supabase
    .from("projects")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id)
    .is("deleted_at", null);

  if (error) throw new Error(`Failed to delete project: ${error.message}`);
}
