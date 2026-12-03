"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  completeTask,
  createTask,
  deferTask,
  reopenTask,
  restoreTask,
  setTaskStatus,
  softDeleteTask,
  updateTask,
} from "@/services/tasks";
import { createProject, deleteProject, updateProject } from "@/services/projects";
import { createCategory, deleteCategory, updateCategory } from "@/services/categories";
import {
  categoryInputSchema,
  projectInputSchema,
  subtaskInputSchema,
  taskInputSchema,
  type CategoryInput,
  type ProjectInput,
  type ProjectStatus,
  type TaskInput,
  type TaskStatus,
} from "./schemas";
import type { ActionResult } from "@/features/inbox/actions";

function revalidateTasks() {
  revalidatePath("/tasks");
  revalidatePath("/today");
  revalidatePath("/inbox");
}

export async function createTaskAction(raw: TaskInput): Promise<ActionResult<{ id: string }>> {
  const parsed = taskInputSchema.safeParse(raw);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    const first = Object.values(flat.fieldErrors).flat()[0] ?? "Check the task details.";
    return { ok: false, error: first, fieldErrors: flat.fieldErrors };
  }
  try {
    const row = await createTask(parsed.data);
    revalidateTasks();
    return { ok: true, data: { id: row.id }, message: "Task created." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to create task." };
  }
}

export async function updateTaskAction(id: string, raw: TaskInput): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid task." };
  const parsed = taskInputSchema.safeParse(raw);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    const first = Object.values(flat.fieldErrors).flat()[0] ?? "Check the task details.";
    return { ok: false, error: first, fieldErrors: flat.fieldErrors };
  }
  try {
    await updateTask(id, parsed.data);
    revalidateTasks();
    return { ok: true, message: "Task updated." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to update task." };
  }
}

export async function createSubtaskAction(parentTaskId: string, title: string): Promise<ActionResult<{ id: string }>> {
  const parsed = subtaskInputSchema.safeParse({ parentTaskId, title });
  if (!parsed.success) return { ok: false, error: "Enter a subtask title." };
  try {
    const row = await createTask({
      title: parsed.data.title,
      description: null,
      categoryId: null,
      projectId: null,
      parentTaskId: parsed.data.parentTaskId,
      priority: "normal",
      dueAt: null,
      estimatedMinutes: null,
      schedulingType: "flexible",
      scheduledStart: null,
      scheduledEnd: null,
      recurrenceRule: null,
    });
    revalidateTasks();
    return { ok: true, data: { id: row.id } };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to add subtask." };
  }
}

export async function toggleTaskCompleteAction(
  id: string,
  currentlyCompleted: boolean,
): Promise<ActionResult<{ nextTaskId: string | null }>> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid task." };
  try {
    if (currentlyCompleted) {
      await reopenTask(id);
      revalidateTasks();
      return { ok: true, data: { nextTaskId: null }, message: "Task reopened." };
    }
    const { nextTaskId } = await completeTask(id);
    revalidateTasks();
    return {
      ok: true,
      data: { nextTaskId },
      message: nextTaskId ? "Completed — next occurrence scheduled." : "Task completed.",
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to update task." };
  }
}

export async function deferTaskAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid task." };
  try {
    await deferTask(id);
    revalidateTasks();
    return { ok: true, message: "Task deferred to the planning pool." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to defer task." };
  }
}

export async function setTaskStatusAction(
  id: string,
  status: Exclude<TaskStatus, "completed">,
): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid task." };
  try {
    await setTaskStatus(id, status);
    revalidateTasks();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to update status." };
  }
}

export async function deleteTaskAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid task." };
  try {
    await softDeleteTask(id);
    revalidateTasks();
    return { ok: true, message: "Task deleted." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to delete task." };
  }
}

export async function restoreTaskAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid task." };
  try {
    await restoreTask(id);
    revalidateTasks();
    return { ok: true, message: "Task restored." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to restore task." };
  }
}

// -----------------------------------------------------------------------------
// Projects
// -----------------------------------------------------------------------------

export async function createProjectAction(raw: ProjectInput): Promise<ActionResult<{ id: string }>> {
  const parsed = projectInputSchema.safeParse(raw);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    return { ok: false, error: Object.values(flat.fieldErrors).flat()[0] ?? "Check the project details." };
  }
  try {
    const row = await createProject(parsed.data);
    revalidateTasks();
    return { ok: true, data: { id: row.id }, message: "Project created." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to create project." };
  }
}

export async function updateProjectAction(
  id: string,
  raw: Partial<ProjectInput> & { status?: ProjectStatus },
): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid project." };
  try {
    await updateProject(id, raw);
    revalidateTasks();
    return { ok: true, message: "Project updated." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to update project." };
  }
}

export async function deleteProjectAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid project." };
  try {
    await deleteProject(id);
    revalidateTasks();
    return { ok: true, message: "Project deleted." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to delete project." };
  }
}

// -----------------------------------------------------------------------------
// Categories
// -----------------------------------------------------------------------------

export async function createCategoryAction(raw: CategoryInput): Promise<ActionResult<{ id: string }>> {
  const parsed = categoryInputSchema.safeParse(raw);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    return { ok: false, error: Object.values(flat.fieldErrors).flat()[0] ?? "Check the category details." };
  }
  try {
    const row = await createCategory(parsed.data);
    revalidateTasks();
    return { ok: true, data: { id: row.id }, message: "Category created." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to create category." };
  }
}

export async function updateCategoryAction(id: string, raw: CategoryInput): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid category." };
  const parsed = categoryInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Invalid category details." };
  try {
    await updateCategory(id, parsed.data);
    revalidateTasks();
    return { ok: true, message: "Category updated." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to update category." };
  }
}

export async function deleteCategoryAction(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Invalid category." };
  try {
    await deleteCategory(id);
    revalidateTasks();
    return { ok: true, message: "Category deleted." };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to delete category." };
  }
}
