"use client";

import { useState, useTransition } from "react";
import {
  Calendar,
  Clock,
  ClockArrowUp,
  FolderKanban,
  Loader2,
  Pencil,
  Plus,
  Repeat,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatShortDue } from "@/lib/dates";
import { formatRecurrence, parseRecurrenceRule } from "@/lib/recurrence";
import { cn } from "@/lib/utils";
import type { CategoryRow } from "@/services/categories";
import type { ProjectWithStats } from "@/services/projects";
import type { TaskWithSubtasks } from "@/services/tasks";
import {
  createSubtaskAction,
  deferTaskAction,
  deleteTaskAction,
  restoreTaskAction,
  toggleTaskCompleteAction,
} from "../actions";
import { breakdownTaskAction, saveAISubtasksAction } from "@/features/assistant/actions";

type Props = {
  task: TaskWithSubtasks | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: CategoryRow[];
  projects: ProjectWithStats[];
  timezone: string;
  onEdit: (task: TaskWithSubtasks) => void;
};

export function TaskDetailSheet({
  task,
  open,
  onOpenChange,
  categories,
  projects,
  timezone,
  onEdit,
}: Props) {
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [aiDrafts, setAiDrafts] = useState<Array<{ title: string; estimatedMinutes?: number | null; selected: boolean }>>([]);
  const [breakingDown, setBreakingDown] = useState(false);
  const [pending, startTransition] = useTransition();

  if (!task) return null;

  function handleAIBreakdown() {
    if (!task) return;
    setBreakingDown(true);
    startTransition(async () => {
      const res = await breakdownTaskAction(task.id);
      setBreakingDown(false);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setAiDrafts((res.data?.subtasks ?? []).map((s) => ({ ...s, selected: true })));
    });
  }

  function handleSaveAIDrafts() {
    if (!task) return;
    const chosen = aiDrafts.filter((d) => d.selected);
    startTransition(async () => {
      const res = await saveAISubtasksAction(task.id, chosen);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setAiDrafts([]);
      if (res.message) toast.success(res.message);
    });
  }

  const category = categories.find((c) => c.id === task.category_id);
  const project = projects.find((p) => p.id === task.project_id);
  const recurrence = parseRecurrenceRule(task.recurrence_rule);
  const isCompleted = task.status === "completed";

  function handleAddSubtask(e: React.FormEvent) {
    e.preventDefault();
    if (!task) return;
    const trimmed = subtaskTitle.trim();
    if (!trimmed) return;
    startTransition(async () => {
      const res = await createSubtaskAction(task.id, trimmed);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setSubtaskTitle("");
    });
  }

  function handleToggleSubtask(subtaskId: string, completed: boolean) {
    startTransition(async () => {
      const res = await toggleTaskCompleteAction(subtaskId, completed);
      if (!res.ok) toast.error(res.error);
    });
  }

  function handleDeleteSubtask(subtaskId: string) {
    startTransition(async () => {
      const res = await deleteTaskAction(subtaskId);
      if (!res.ok) toast.error(res.error);
    });
  }

  function handleDefer() {
    if (!task) return;
    startTransition(async () => {
      const res = await deferTaskAction(task.id);
      if (!res.ok) toast.error(res.error);
      else if (res.message) toast.success(res.message);
    });
  }

  function handleDelete() {
    if (!task) return;
    const deletedId = task.id;
    startTransition(async () => {
      const res = await deleteTaskAction(deletedId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      onOpenChange(false);
      toast.success("Task deleted.", {
        action: {
          label: "Undo",
          onClick: () => {
            void restoreTaskAction(deletedId);
          },
        },
      });
    });
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col gap-0 overflow-y-auto sm:max-w-md">
        <SheetHeader className="border-b pb-4">
          <div className="flex items-start gap-2.5 pr-6">
            <Checkbox
              checked={isCompleted}
              disabled={pending}
              aria-label={isCompleted ? "Reopen task" : "Complete task"}
              onCheckedChange={() => {
                startTransition(async () => {
                  const res = await toggleTaskCompleteAction(task.id, isCompleted);
                  if (!res.ok) toast.error(res.error);
                  else if (res.message) toast.success(res.message);
                });
              }}
              className="mt-1"
            />
            <div className="min-w-0 flex-1">
              <SheetTitle className={cn("text-base", isCompleted && "line-through text-muted-foreground")}>
                {task.title}
              </SheetTitle>
              <SheetDescription className="mt-1 flex flex-wrap items-center gap-1.5">
                <Badge variant="outline" className="capitalize">
                  {task.priority}
                </Badge>
                <Badge variant="secondary" className="capitalize">
                  {task.status.replace("_", " ")}
                </Badge>
                {task.defer_count > 0 ? (
                  <Badge variant="outline">Deferred ×{task.defer_count}</Badge>
                ) : null}
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <div className="grid gap-5 p-4">
          {task.description ? (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
              {task.description}
            </p>
          ) : null}

          <dl className="grid gap-2 text-sm">
            {category ? (
              <div className="flex items-center gap-2">
                <span
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: category.color ?? "#6366f1" }}
                  aria-hidden
                />
                <span className="text-muted-foreground">Category:</span>
                <span>{category.name}</span>
              </div>
            ) : null}
            {project ? (
              <div className="flex items-center gap-2">
                <FolderKanban className="size-4 text-muted-foreground" aria-hidden />
                <span className="text-muted-foreground">Project:</span>
                <span>{project.name}</span>
              </div>
            ) : null}
            {task.due_at ? (
              <div className="flex items-center gap-2">
                <Calendar className="size-4 text-muted-foreground" aria-hidden />
                <span className="text-muted-foreground">Due:</span>
                <span>{formatShortDue(task.due_at, timezone)}</span>
              </div>
            ) : null}
            {task.estimated_minutes ? (
              <div className="flex items-center gap-2">
                <Clock className="size-4 text-muted-foreground" aria-hidden />
                <span className="text-muted-foreground">Estimate:</span>
                <span>{task.estimated_minutes} min</span>
              </div>
            ) : null}
            {recurrence ? (
              <div className="flex items-center gap-2">
                <Repeat className="size-4 text-muted-foreground" aria-hidden />
                <span className="text-muted-foreground">Repeats:</span>
                <span>{formatRecurrence(recurrence)}</span>
              </div>
            ) : null}
          </dl>

          <Separator />

          <section aria-labelledby="subtasks-heading" className="grid gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 id="subtasks-heading" className="text-sm font-medium">
                Subtasks ({task.subtasks.filter((s) => s.status === "completed").length}/{task.subtasks.length})
              </h3>
              <Button
                size="xs"
                variant="secondary"
                disabled={pending || breakingDown}
                onClick={handleAIBreakdown}
              >
                {breakingDown ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                ) : (
                  <Sparkles className="size-3.5" aria-hidden />
                )}
                Break down with AI
              </Button>
            </div>

            {aiDrafts.length > 0 ? (
              <div className="grid gap-2 rounded-lg border bg-muted/30 p-3">
                <div className="flex items-center justify-between text-xs">
                  <Badge variant="secondary" className="gap-1 text-[10px]">
                    <Sparkles className="size-3" aria-hidden />
                    AI suggested subtasks
                  </Badge>
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-foreground"
                    onClick={() => setAiDrafts([])}
                  >
                    Dismiss
                  </button>
                </div>
                <ul className="grid gap-1.5">
                  {aiDrafts.map((d, idx) => (
                    <li key={idx} className="flex items-center gap-2 text-xs">
                      <Checkbox
                        checked={d.selected}
                        aria-label={`Select subtask ${d.title}`}
                        onCheckedChange={(checked) =>
                          setAiDrafts((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, selected: Boolean(checked) } : item)),
                          )
                        }
                      />
                      <span className="flex-1">{d.title}</span>
                      {d.estimatedMinutes ? (
                        <span className="text-muted-foreground">{d.estimatedMinutes}m</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
                <Button size="xs" disabled={pending || aiDrafts.every((d) => !d.selected)} onClick={handleSaveAIDrafts}>
                  Add selected subtasks
                </Button>
              </div>
            ) : null}

            {task.subtasks.length > 0 ? (
              <ul className="grid gap-1.5">
                {task.subtasks.map((sub) => {
                  const subDone = sub.status === "completed";
                  return (
                    <li
                      key={sub.id}
                      className="flex items-center gap-2 rounded-md border px-2.5 py-2 text-sm"
                    >
                      <Checkbox
                        checked={subDone}
                        disabled={pending}
                        aria-label={`Toggle subtask ${sub.title}`}
                        onCheckedChange={() => handleToggleSubtask(sub.id, subDone)}
                      />
                      <span className={cn("flex-1", subDone && "line-through text-muted-foreground")}>
                        {sub.title}
                      </span>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={`Delete subtask ${sub.title}`}
                        disabled={pending}
                        onClick={() => handleDeleteSubtask(sub.id)}
                      >
                        <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" aria-hidden />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">Break this task into smaller steps below.</p>
            )}

            <form onSubmit={handleAddSubtask} className="flex gap-2">
              <Input
                value={subtaskTitle}
                onChange={(e) => setSubtaskTitle(e.target.value)}
                placeholder="Add a subtask…"
                aria-label="New subtask"
                disabled={pending}
              />
              <Button type="submit" size="sm" variant="secondary" disabled={pending || !subtaskTitle.trim()}>
                {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />}
                Add
              </Button>
            </form>
          </section>

          <Separator />

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                onOpenChange(false);
                onEdit(task);
              }}
            >
              <Pencil className="size-3.5" aria-hidden />
              Edit
            </Button>
            {!isCompleted ? (
              <Button size="sm" variant="outline" disabled={pending} onClick={handleDefer}>
                <ClockArrowUp className="size-3.5" aria-hidden />
                Defer
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="destructive"
              disabled={pending}
              onClick={handleDelete}
              className="ml-auto"
            >
              <Trash2 className="size-3.5" aria-hidden />
              Delete
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
