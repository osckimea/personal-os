"use client";

import { useState, useTransition } from "react";
import { Loader2, Repeat } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toDatetimeLocalValue } from "@/lib/dates";
import { parseRecurrenceRule, type RecurrenceRule } from "@/lib/recurrence";
import type { CategoryRow } from "@/services/categories";
import type { ProjectWithStats } from "@/services/projects";
import type { TaskRow } from "@/services/tasks";
import type { TaskInput, TaskPriority, SchedulingType } from "../schemas";
import { createTaskAction, updateTaskAction } from "../actions";
import { convertInboxToTaskAction } from "@/features/inbox/actions";

const DAY_LABELS = [
  { value: 1, label: "Mo" },
  { value: 2, label: "Tu" },
  { value: 3, label: "We" },
  { value: 4, label: "Th" },
  { value: 5, label: "Fr" },
  { value: 6, label: "Sa" },
  { value: 0, label: "Su" },
];

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: CategoryRow[];
  projects: ProjectWithStats[];
  /** Existing task when editing. */
  task?: TaskRow | null;
  /** When converting an inbox item to a task. */
  inboxItem?: {
    id: string;
    content: string;
    suggestedTitle?: string;
    suggestedDescription?: string | null;
    suggestedPriority?: TaskPriority;
    suggestedDueAt?: string | null;
    suggestedMinutes?: number | null;
    suggestedCategoryId?: string | null;
  } | null;
  /** Default project when adding from a project view. */
  defaultProjectId?: string | null;
  onSuccess?: () => void;
};

const selectClass =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30";

export function TaskFormDialog({
  open,
  onOpenChange,
  categories,
  projects,
  task,
  inboxItem,
  defaultProjectId,
  onSuccess,
}: Props) {
  const existingRule = parseRecurrenceRule(task?.recurrence_rule);
  const [title, setTitle] = useState(
    task?.title ?? inboxItem?.suggestedTitle ?? inboxItem?.content.slice(0, 200) ?? "",
  );
  const [description, setDescription] = useState(
    task?.description ??
      inboxItem?.suggestedDescription ??
      (inboxItem && inboxItem.content.length > 200 ? inboxItem.content : ""),
  );
  const [priority, setPriority] = useState<TaskPriority>(
    (task?.priority as TaskPriority) ?? inboxItem?.suggestedPriority ?? "normal",
  );
  const [categoryId, setCategoryId] = useState(
    task?.category_id ?? inboxItem?.suggestedCategoryId ?? "",
  );
  const [projectId, setProjectId] = useState(task?.project_id ?? defaultProjectId ?? "");
  const [dueAt, setDueAt] = useState(toDatetimeLocalValue(task?.due_at ?? inboxItem?.suggestedDueAt));
  const [estimatedMinutes, setEstimatedMinutes] = useState(
    task?.estimated_minutes
      ? String(task.estimated_minutes)
      : inboxItem?.suggestedMinutes
        ? String(inboxItem.suggestedMinutes)
        : "",
  );
  const [schedulingType, setSchedulingType] = useState<SchedulingType>(
    (task?.scheduling_type as SchedulingType) ?? "flexible",
  );
  const [scheduledStart, setScheduledStart] = useState(toDatetimeLocalValue(task?.scheduled_start));
  const [scheduledEnd, setScheduledEnd] = useState(toDatetimeLocalValue(task?.scheduled_end));

  const [recFreq, setRecFreq] = useState<"" | "daily" | "weekly" | "monthly">(
    existingRule?.frequency ?? "",
  );
  const [recInterval, setRecInterval] = useState(String(existingRule?.interval ?? 1));
  const [recDays, setRecDays] = useState<number[]>(existingRule?.daysOfWeek ?? []);
  const [recEndDate, setRecEndDate] = useState(existingRule?.endDate ?? "");

  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggleDay(day: number) {
    setRecDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    let recurrenceRule: RecurrenceRule | null = null;
    if (recFreq) {
      recurrenceRule = {
        frequency: recFreq,
        interval: Math.max(1, Number(recInterval) || 1),
        ...(recFreq === "weekly" && recDays.length ? { daysOfWeek: recDays } : {}),
        ...(recEndDate ? { endDate: recEndDate } : {}),
      };
    }

    const payload: TaskInput = {
      title,
      description: description.trim() ? description.trim() : null,
      categoryId: categoryId || null,
      projectId: projectId || null,
      parentTaskId: null,
      priority,
      dueAt: dueAt ? new Date(dueAt).toISOString() : null,
      estimatedMinutes: estimatedMinutes ? Number(estimatedMinutes) : null,
      schedulingType,
      scheduledStart: schedulingType === "fixed" && scheduledStart ? new Date(scheduledStart).toISOString() : null,
      scheduledEnd: schedulingType === "fixed" && scheduledEnd ? new Date(scheduledEnd).toISOString() : null,
      recurrenceRule,
    };

    startTransition(async () => {
      const res = inboxItem
        ? await convertInboxToTaskAction(inboxItem.id, payload)
        : task
          ? await updateTaskAction(task.id, payload)
          : await createTaskAction(payload);

      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (res.message) toast.success(res.message);
      onOpenChange(false);
      onSuccess?.();
    });
  }

  const heading = inboxItem ? "Convert to task" : task ? "Edit task" : "New task";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{heading}</DialogTitle>
          <DialogDescription>
            {inboxItem
              ? "Your original inbox note will stay preserved in Inbox history."
              : "Set the details that help Personal OS prioritize and schedule this."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-4">
          {error ? (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}

          <div className="grid gap-1.5">
            <Label htmlFor="task-title">Title</Label>
            <Input
              id="task-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What needs to be done?"
              required
              autoFocus
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="task-desc">Notes</Label>
            <Textarea
              id="task-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional context or links…"
              rows={2}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="task-priority">Priority</Label>
              <select
                id="task-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className={selectClass}
              >
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="task-duration">Duration (min)</Label>
              <Input
                id="task-duration"
                type="number"
                min={1}
                max={1440}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value)}
                placeholder="e.g. 30"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="task-category">Category</Label>
              <select
                id="task-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className={selectClass}
              >
                <option value="">None</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="task-project">Project</Label>
              <select
                id="task-project"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className={selectClass}
              >
                <option value="">None</option>
                {projects
                  .filter((p) => p.status === "active" || p.id === projectId)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="task-due">Deadline</Label>
              <Input
                id="task-due"
                type="datetime-local"
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="task-scheduling">Scheduling</Label>
              <select
                id="task-scheduling"
                value={schedulingType}
                onChange={(e) => setSchedulingType(e.target.value as SchedulingType)}
                className={selectClass}
              >
                <option value="flexible">Flexible</option>
                <option value="fixed">Fixed time</option>
              </select>
            </div>
          </div>

          {schedulingType === "fixed" ? (
            <div className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/30 p-3">
              <div className="grid gap-1.5">
                <Label htmlFor="task-start">Start time</Label>
                <Input
                  id="task-start"
                  type="datetime-local"
                  value={scheduledStart}
                  onChange={(e) => setScheduledStart(e.target.value)}
                  required
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="task-end">End time</Label>
                <Input
                  id="task-end"
                  type="datetime-local"
                  value={scheduledEnd}
                  onChange={(e) => setScheduledEnd(e.target.value)}
                />
              </div>
            </div>
          ) : null}

          <div className="grid gap-2.5 rounded-lg border p-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Repeat className="size-4 text-muted-foreground" aria-hidden />
              Repeat
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="task-rec-freq" className="text-xs text-muted-foreground">
                  Frequency
                </Label>
                <select
                  id="task-rec-freq"
                  value={recFreq}
                  onChange={(e) => setRecFreq(e.target.value as "" | "daily" | "weekly" | "monthly")}
                  className={selectClass}
                >
                  <option value="">Does not repeat</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
              {recFreq ? (
                <div className="grid gap-1.5">
                  <Label htmlFor="task-rec-interval" className="text-xs text-muted-foreground">
                    Every N {recFreq === "daily" ? "days" : recFreq === "weekly" ? "weeks" : "months"}
                  </Label>
                  <Input
                    id="task-rec-interval"
                    type="number"
                    min={1}
                    max={365}
                    value={recInterval}
                    onChange={(e) => setRecInterval(e.target.value)}
                  />
                </div>
              ) : null}
            </div>
            {recFreq === "weekly" ? (
              <div className="flex flex-wrap gap-1.5">
                {DAY_LABELS.map((d) => {
                  const active = recDays.includes(d.value);
                  return (
                    <Button
                      key={d.value}
                      type="button"
                      size="xs"
                      variant={active ? "default" : "outline"}
                      onClick={() => toggleDay(d.value)}
                    >
                      {d.label}
                    </Button>
                  );
                })}
              </div>
            ) : null}
            {recFreq ? (
              <div className="grid gap-1.5">
                <Label htmlFor="task-rec-end" className="text-xs text-muted-foreground">
                  End date (optional)
                </Label>
                <Input
                  id="task-rec-end"
                  type="date"
                  value={recEndDate}
                  onChange={(e) => setRecEndDate(e.target.value)}
                />
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              {inboxItem ? "Create task" : task ? "Save changes" : "Add task"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
