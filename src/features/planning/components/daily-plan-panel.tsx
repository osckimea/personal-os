"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ClockArrowUp,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/page";
import { cn } from "@/lib/utils";
import type { DailyPlanView } from "@/services/planning";
import {
  addTaskToPlanAction,
  cancelTaskAction,
  confirmDailyPlanAction,
  generateDailyPlanAction,
  removePlanItemAction,
  reorderPlanItemAction,
  togglePlanItemPriorityAction,
} from "../actions";
import { deferTaskAction, toggleTaskCompleteAction } from "@/features/tasks/actions";
import { generateDailyBriefingAction } from "@/features/assistant/actions";
import type { DailyBriefing } from "@/lib/ai/schemas";

function formatTimeRange(startIso: string | null, endIso: string | null, timeZone: string): string | null {
  if (!startIso) return null;
  const fmt = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  });
  const start = fmt.format(new Date(startIso));
  if (!endIso) return start;
  return `${start}–${fmt.format(new Date(endIso))}`;
}

function formatHoursMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function DailyPlanPanel({ view }: { view: DailyPlanView }) {
  const [confirmRegenOpen, setConfirmRegenOpen] = useState(false);
  const [showPool, setShowPool] = useState(false);
  const [briefing, setBriefing] = useState<DailyBriefing | null>(null);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleBriefing() {
    setPendingKey("briefing");
    startTransition(async () => {
      const res = await generateDailyBriefingAction();
      setPendingKey(null);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (res.data) setBriefing(res.data);
    });
  }

  const { plan, items, conflicts, unscheduledTasks, unfinishedFromPrior, timezone } = view;
  const openBufferMinutes = Math.max(0, view.totalWorkMinutes - view.scheduledMinutes);
  const fillPct = Math.min(100, Math.round((view.scheduledMinutes / Math.max(1, view.totalWorkMinutes)) * 100));
  const completedCount = items.filter((i) => i.task?.status === "completed").length;

  function handleGenerate(force = false) {
    setPendingKey("generate");
    startTransition(async () => {
      const res = await generateDailyPlanAction(view.planDate, force);
      setPendingKey(null);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (res.data?.requiresConfirmation) {
        setConfirmRegenOpen(true);
        return;
      }
      setConfirmRegenOpen(false);
      if (res.message) toast.success(res.message);
    });
  }

  function handleConfirmPlan() {
    if (!plan) return;
    setPendingKey("confirm");
    startTransition(async () => {
      const res = await confirmDailyPlanAction(plan.id);
      setPendingKey(null);
      if (!res.ok) toast.error(res.error);
      else if (res.message) toast.success(res.message);
    });
  }

  function runItemAction(key: string, fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) {
    setPendingKey(key);
    startTransition(async () => {
      const res = await fn();
      setPendingKey(null);
      if (!res.ok && res.error) toast.error(res.error);
      else if (res.ok && res.message) toast.success(res.message);
    });
  }

  return (
    <div className="grid gap-4">
      {unfinishedFromPrior.length > 0 ? (
        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <RotateCcw className="size-4 text-amber-600 dark:text-amber-400" aria-hidden />
              Unfinished from your last plan ({unfinishedFromPrior.length})
            </CardTitle>
            <CardDescription>
              Decide what happens to these — Personal OS never auto-completes missed tasks.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2">
              {unfinishedFromPrior.map((task) => {
                const busy = pendingKey === `carry-${task.id}`;
                return (
                  <li
                    key={task.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    <span className="font-medium">{task.title}</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {plan ? (
                        <Button
                          size="xs"
                          variant="outline"
                          disabled={busy || pending}
                          onClick={() =>
                            runItemAction(`carry-${task.id}`, () => addTaskToPlanAction(plan.id, task.id))
                          }
                        >
                          <Plus className="size-3.5" aria-hidden />
                          Add to today
                        </Button>
                      ) : null}
                      <Button
                        size="xs"
                        variant="outline"
                        disabled={busy || pending}
                        onClick={() => runItemAction(`carry-${task.id}`, () => deferTaskAction(task.id))}
                      >
                        <ClockArrowUp className="size-3.5" aria-hidden />
                        Defer
                      </Button>
                      <Button
                        size="xs"
                        variant="ghost"
                        disabled={busy || pending}
                        onClick={() => runItemAction(`carry-${task.id}`, () => cancelTaskAction(task.id))}
                      >
                        No longer needed
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Sparkles className="size-4" aria-hidden />
                  Today&apos;s plan
                </CardTitle>
                {plan ? (
                  <>
                    <Badge variant={plan.status === "confirmed" ? "default" : "secondary"} className="capitalize">
                      {plan.status}
                    </Badge>
                    {plan.is_user_edited ? <Badge variant="outline">Edited</Badge> : null}
                    <span className="text-xs text-muted-foreground">v{plan.generation_version}</span>
                  </>
                ) : null}
              </div>
              <CardDescription className="mt-1">
                {plan?.ai_summary ?? "Prepare a manageable schedule from your responsibilities and available time."}
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={pending}
                onClick={handleBriefing}
              >
                {pendingKey === "briefing" ? (
                  <Loader2 className="animate-spin" aria-hidden />
                ) : (
                  <Sparkles className="size-3.5" aria-hidden />
                )}
                AI Briefing
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => handleGenerate(false)}
              >
                {pendingKey === "generate" ? (
                  <Loader2 className="animate-spin" aria-hidden />
                ) : (
                  <RefreshCw className="size-3.5" aria-hidden />
                )}
                {plan ? "Regenerate" : "Prepare my day"}
              </Button>
              {plan && plan.status === "draft" ? (
                <Button size="sm" disabled={pending} onClick={handleConfirmPlan}>
                  {pendingKey === "confirm" ? (
                    <Loader2 className="animate-spin" aria-hidden />
                  ) : (
                    <Check className="size-3.5" aria-hidden />
                  )}
                  Confirm plan
                </Button>
              ) : null}
            </div>
          </div>

          {plan && items.length > 0 ? (
            <div className="grid gap-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  {formatHoursMinutes(view.scheduledMinutes)} scheduled · {formatHoursMinutes(openBufferMinutes)} open buffer
                  {" "}({view.preferences.dayStart}–{view.preferences.dayEnd})
                </span>
                <span>
                  {completedCount}/{items.filter((i) => i.task).length} tasks done
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className={cn(
                    "h-full rounded-full transition-all",
                    fillPct > view.preferences.maxAllocatedPercent ? "bg-amber-500" : "bg-primary",
                  )}
                  style={{ width: `${fillPct}%` }}
                />
              </div>
            </div>
          ) : null}
        </CardHeader>

        <CardContent className="grid gap-4">
          {briefing ? (
            <div className="grid gap-2 rounded-lg border bg-muted/30 p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="secondary" className="gap-1 text-[10px]">
                  <Sparkles className="size-3" aria-hidden />
                  AI Daily Briefing
                </Badge>
                <button
                  type="button"
                  onClick={() => setBriefing(null)}
                  className="text-xs text-muted-foreground hover:text-foreground"
                >
                  Dismiss
                </button>
              </div>
              <p className="text-sm leading-relaxed">{briefing.summary}</p>
              {briefing.recommendations.length > 0 ? (
                <ul className="grid gap-1 border-t pt-2 text-xs text-muted-foreground">
                  {briefing.recommendations.map((r, i) => (
                    <li key={i}>
                      <span className="font-medium text-foreground">{r.title}:</span> {r.reason}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          {conflicts.length > 0 ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <div className="grid gap-1">
                <p className="font-medium">Fixed schedule conflict detected</p>
                {conflicts.map((c, idx) => (
                  <p key={idx} className="text-xs">
                    &ldquo;{c.first.title}&rdquo; overlaps with &ldquo;{c.second.title}&rdquo;. Fixed items are never moved automatically — adjust one manually.
                  </p>
                ))}
              </div>
            </div>
          ) : null}

          {!plan || items.length === 0 ? (
            <EmptyState
              icon={Sparkles}
              title="Nothing scheduled for today yet"
              description="Capture tasks in your Inbox or add them in Tasks & Projects, then click Prepare my day."
            >
              <Button size="sm" variant="outline" asChild>
                <Link href="/tasks">Open Tasks &amp; Projects</Link>
              </Button>
            </EmptyState>
          ) : (
            <ol className="grid gap-2">
              {items.map((item, idx) => {
                const isEvent = Boolean(item.event);
                const isFixedTask = item.task?.scheduling_type === "fixed";
                const isFixed = isEvent || isFixedTask;
                const title = item.event?.title ?? item.task?.title ?? "";
                const isCompleted = item.task?.status === "completed";
                const timeRange = formatTimeRange(item.scheduled_start, item.scheduled_end, timezone);
                const busy = pendingKey === item.id;

                return (
                  <li
                    key={item.id}
                    className={cn(
                      "flex items-start gap-2.5 rounded-lg border p-3 transition-colors",
                      item.is_priority && !isCompleted && "border-primary/40 bg-primary/[0.03]",
                      isFixed && "bg-muted/30",
                    )}
                  >
                    {item.task ? (
                      <Checkbox
                        checked={isCompleted}
                        disabled={busy || pending}
                        aria-label={isCompleted ? `Reopen ${title}` : `Complete ${title}`}
                        onCheckedChange={() =>
                          runItemAction(item.id, () => toggleTaskCompleteAction(item.task!.id, isCompleted))
                        }
                        className="mt-0.5"
                      />
                    ) : (
                      <Lock className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden />
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {timeRange ? (
                          <span className="font-mono text-xs text-muted-foreground">{timeRange}</span>
                        ) : null}
                        <span
                          className={cn(
                            "text-sm font-medium",
                            isCompleted && "line-through text-muted-foreground",
                          )}
                        >
                          {title}
                        </span>
                        {isFixed ? (
                          <Badge variant="outline" className="text-[10px]">
                            Fixed
                          </Badge>
                        ) : null}
                        {item.is_priority ? (
                          <Badge variant="default" className="text-[10px]">
                            Priority
                          </Badge>
                        ) : null}
                      </div>
                      {item.scheduling_reason ? (
                        <p className="mt-1 text-xs text-muted-foreground">{item.scheduling_reason}</p>
                      ) : null}
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      {!isEvent ? (
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label={`Toggle priority for ${title}`}
                          disabled={busy || pending}
                          onClick={() =>
                            runItemAction(item.id, () => togglePlanItemPriorityAction(plan.id, item.id))
                          }
                        >
                          <Star
                            className={cn(
                              "size-3.5",
                              item.is_priority
                                ? "fill-amber-400 text-amber-500"
                                : "text-muted-foreground",
                            )}
                            aria-hidden
                          />
                        </Button>
                      ) : null}
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={`Move ${title} up`}
                        disabled={idx === 0 || busy || pending}
                        onClick={() =>
                          runItemAction(item.id, () => reorderPlanItemAction(plan.id, item.id, "up"))
                        }
                      >
                        <ArrowUp className="size-3.5 text-muted-foreground" aria-hidden />
                      </Button>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={`Move ${title} down`}
                        disabled={idx === items.length - 1 || busy || pending}
                        onClick={() =>
                          runItemAction(item.id, () => reorderPlanItemAction(plan.id, item.id, "down"))
                        }
                      >
                        <ArrowDown className="size-3.5 text-muted-foreground" aria-hidden />
                      </Button>
                      {item.task && !isCompleted ? (
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label={`Defer ${title}`}
                          disabled={busy || pending}
                          onClick={() => runItemAction(item.id, () => deferTaskAction(item.task!.id))}
                        >
                          <ClockArrowUp className="size-3.5 text-muted-foreground" aria-hidden />
                        </Button>
                      ) : null}
                      {!isFixed ? (
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label={`Remove ${title} from today`}
                          disabled={busy || pending}
                          onClick={() =>
                            runItemAction(item.id, () => removePlanItemAction(plan.id, item.id))
                          }
                        >
                          <X className="size-3.5 text-muted-foreground hover:text-destructive" aria-hidden />
                        </Button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          {plan && unscheduledTasks.length > 0 ? (
            <div className="border-t pt-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-muted-foreground">
                  Can wait ({unscheduledTasks.length} in planning pool)
                </p>
                <Button size="xs" variant="ghost" onClick={() => setShowPool((s) => !s)}>
                  {showPool ? "Hide" : "Show"}
                </Button>
              </div>
              {showPool ? (
                <ul className="mt-2 grid gap-1.5">
                  {unscheduledTasks.map((task) => (
                    <li
                      key={task.id}
                      className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
                    >
                      <span className="truncate">{task.title}</span>
                      <Button
                        size="xs"
                        variant="outline"
                        disabled={pending}
                        onClick={() =>
                          runItemAction(`add-${task.id}`, () => addTaskToPlanAction(plan.id, task.id))
                        }
                      >
                        <Plus className="size-3.5" aria-hidden />
                        Add to today
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Dialog open={confirmRegenOpen} onOpenChange={setConfirmRegenOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Replace your edited plan?</DialogTitle>
            <DialogDescription>
              You&apos;ve edited or confirmed today&apos;s plan. Regenerating will create a new draft plan (your current version is preserved in history).
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmRegenOpen(false)}>
              Keep my plan
            </Button>
            <Button disabled={pending} onClick={() => handleGenerate(true)}>
              {pendingKey === "generate" ? <Loader2 className="animate-spin" aria-hidden /> : null}
              Regenerate anyway
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
