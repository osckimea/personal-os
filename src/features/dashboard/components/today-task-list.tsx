"use client";

import { useState, useTransition } from "react";
import { Calendar, ClockArrowUp, Repeat } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { formatShortDue } from "@/lib/dates";
import { formatRecurrence, parseRecurrenceRule } from "@/lib/recurrence";
import { cn } from "@/lib/utils";
import type { TaskRow } from "@/services/tasks";
import { deferTaskAction, toggleTaskCompleteAction } from "@/features/tasks/actions";

type Props = {
  tasks: TaskRow[];
  timezone: string;
  nowIso: string;
  emptyText: string;
};

export function TodayTaskList({ tasks, timezone, nowIso, emptyText }: Props) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const nowMs = new Date(nowIso).getTime();

  if (tasks.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyText}</p>;
  }

  function handleComplete(task: TaskRow) {
    setPendingId(task.id);
    startTransition(async () => {
      const res = await toggleTaskCompleteAction(task.id, false);
      setPendingId(null);
      if (!res.ok) toast.error(res.error);
      else if (res.message) toast.success(res.message);
    });
  }

  function handleDefer(id: string) {
    setPendingId(id);
    startTransition(async () => {
      const res = await deferTaskAction(id);
      setPendingId(null);
      if (!res.ok) toast.error(res.error);
      else if (res.message) toast.success(res.message);
    });
  }

  return (
    <ul className="grid gap-2">
      {tasks.map((t) => {
        const overdue = t.due_at ? new Date(t.due_at).getTime() < nowMs : false;
        const recurrence = parseRecurrenceRule(t.recurrence_rule);
        const busy = pendingId === t.id;

        return (
          <li
            key={t.id}
            className="flex items-start gap-2.5 rounded-md border px-3 py-2.5 text-sm"
          >
            <Checkbox
              checked={false}
              disabled={busy}
              aria-label={`Complete ${t.title}`}
              onCheckedChange={() => handleComplete(t)}
              className="mt-0.5"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium">{t.title}</span>
                {t.priority === "urgent" ? (
                  <Badge variant="destructive" className="text-[10px]">
                    Urgent
                  </Badge>
                ) : t.priority === "high" ? (
                  <Badge variant="outline" className="text-[10px]">
                    High
                  </Badge>
                ) : null}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                {t.due_at ? (
                  <span className={cn("inline-flex items-center gap-1", overdue && "font-medium text-destructive")}>
                    <Calendar className="size-3" aria-hidden />
                    {overdue ? "Overdue · " : ""}
                    {formatShortDue(t.due_at, timezone)}
                  </span>
                ) : null}
                {recurrence ? (
                  <span className="inline-flex items-center gap-1">
                    <Repeat className="size-3" aria-hidden />
                    {formatRecurrence(recurrence)}
                  </span>
                ) : null}
              </div>
            </div>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={`Defer ${t.title}`}
              disabled={busy}
              onClick={() => handleDefer(t.id)}
            >
              <ClockArrowUp className="size-3.5 text-muted-foreground" aria-hidden />
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
