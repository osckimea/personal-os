"use client";

import { useMemo, useState, useTransition } from "react";
import {
  AlertTriangle,
  Bell,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Link2,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Unlink,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/page";
import { formatShortDue, localDateKey } from "@/lib/dates";
import { computeFreeSlots, detectFixedConflicts, localWallTimeToDate } from "@/lib/planning/slots";
import type { PlanningPreferences } from "@/lib/planning/preferences";
import type { FixedBlock } from "@/lib/planning/types";
import type { CategoryRow } from "@/services/categories";
import type { EventRow, IntegrationStatusRow } from "@/services/events";
import type { ReminderRow } from "@/services/reminders";
import type { TaskWithSubtasks } from "@/services/tasks";
import {
  createReminderAction,
  deleteEventAction,
  disconnectGoogleCalendarAction,
  dismissReminderAction,
  snoozeReminderAction,
  syncGoogleCalendarAction,
} from "../actions";
import { EventFormDialog } from "./event-form-dialog";

type Props = {
  initialDate: string; // YYYY-MM-DD in user's timezone
  timezone: string;
  preferences: PlanningPreferences;
  events: EventRow[];
  tasks: TaskWithSubtasks[];
  reminders: ReminderRow[];
  categories: CategoryRow[];
  googleIntegration: IntegrationStatusRow | null;
  googleConfigured: boolean;
};

function addDays(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function formatDayHeading(isoDate: string, timeZone: string): string {
  const dt = localWallTimeToDate(isoDate, "12:00", timeZone);
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone,
  }).format(dt);
}

function formatTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  }).format(new Date(iso));
}

export function CalendarWorkspace({
  initialDate,
  timezone,
  preferences,
  events,
  tasks,
  reminders,
  categories,
  googleIntegration,
  googleConfigured,
}: Props) {
  const [viewMode, setViewMode] = useState<"day" | "week">("day");
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [eventDialogOpen, setEventDialogOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventRow | null>(null);

  const [remTitle, setRemTitle] = useState("");
  const [remTime, setRemTime] = useState(`${initialDate}T16:00`);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const visibleDates = useMemo(() => {
    if (viewMode === "day") return [selectedDate];
    return Array.from({ length: 7 }, (_, i) => addDays(selectedDate, i));
  }, [selectedDate, viewMode]);

  const activeTasks = useMemo(
    () => tasks.filter((t) => !["completed", "cancelled"].includes(t.status)),
    [tasks],
  );

  // Selected day's fixed blocks -> conflicts & free slots
  const { dayEvents, dayFixedTasks, dayDeadlines, conflicts, freeSlots } = useMemo(() => {
    const dayEvs = events.filter(
      (ev) => localDateKey(new Date(ev.start_at), timezone) === selectedDate,
    );
    const fixedTs = activeTasks.filter(
      (t) =>
        t.scheduling_type === "fixed" &&
        t.scheduled_start &&
        localDateKey(new Date(t.scheduled_start), timezone) === selectedDate,
    );
    const deadlines = activeTasks.filter(
      (t) => t.due_at && localDateKey(new Date(t.due_at), timezone) === selectedDate,
    );

    const blocks: FixedBlock[] = [];
    for (const ev of dayEvs) {
      if (ev.is_all_day) continue;
      blocks.push({
        kind: "event",
        id: ev.id,
        title: ev.title,
        startMs: new Date(ev.start_at).getTime(),
        endMs: new Date(ev.end_at).getTime(),
      });
    }
    for (const t of fixedTs) {
      const s = new Date(t.scheduled_start!).getTime();
      const dur = (t.estimated_minutes ?? preferences.defaultTaskMinutes) * 60_000;
      const e = t.scheduled_end ? new Date(t.scheduled_end).getTime() : s + dur;
      blocks.push({ kind: "task", id: t.id, title: t.title, startMs: s, endMs: Math.max(e, s + 60_000) });
    }

    const workWindow = {
      startMs: localWallTimeToDate(selectedDate, preferences.dayStart, timezone).getTime(),
      endMs: localWallTimeToDate(selectedDate, preferences.dayEnd, timezone).getTime(),
    };
    const { freeSlots: slots } = computeFreeSlots(workWindow, blocks, preferences.bufferMinutes);

    return {
      dayEvents: dayEvs,
      dayFixedTasks: fixedTs,
      dayDeadlines: deadlines,
      conflicts: detectFixedConflicts(blocks),
      freeSlots: slots,
    };
  }, [events, activeTasks, selectedDate, timezone, preferences]);

  function handleDeleteEvent(id: string) {
    setPendingKey(id);
    startTransition(async () => {
      const res = await deleteEventAction(id);
      setPendingKey(null);
      if (!res.ok) toast.error(res.error);
      else if (res.message) toast.success(res.message);
    });
  }

  function handleAddReminder(e: React.FormEvent) {
    e.preventDefault();
    if (!remTitle.trim() || !remTime) return;
    setPendingKey("add-rem");
    startTransition(async () => {
      const res = await createReminderAction({
        title: remTitle.trim(),
        remindAt: new Date(remTime).toISOString(),
        reminderType: "custom",
        taskId: null,
        eventId: null,
      });
      setPendingKey(null);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setRemTitle("");
      toast.success("Reminder scheduled.");
    });
  }

  function handleSyncGoogle() {
    setPendingKey("sync");
    startTransition(async () => {
      const res = await syncGoogleCalendarAction();
      setPendingKey(null);
      if (!res.ok) toast.error(res.error);
      else if (res.message) toast.success(res.message);
    });
  }

  function handleDisconnectGoogle() {
    setPendingKey("disconnect");
    startTransition(async () => {
      const res = await disconnectGoogleCalendarAction();
      setPendingKey(null);
      if (!res.ok) toast.error(res.error);
      else if (res.message) toast.success(res.message);
    });
  }

  const isConnected = googleIntegration?.sync_status === "connected";

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as "day" | "week")}>
            <TabsList>
              <TabsTrigger value="day">Day</TabsTrigger>
              <TabsTrigger value="week">Week</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex items-center gap-1">
            <Button
              size="icon-sm"
              variant="outline"
              aria-label="Previous"
              onClick={() => setSelectedDate((d) => addDays(d, viewMode === "day" ? -1 : -7))}
            >
              <ChevronLeft className="size-4" aria-hidden />
            </Button>
            <Button size="sm" variant="outline" onClick={() => setSelectedDate(initialDate)}>
              Today
            </Button>
            <Button
              size="icon-sm"
              variant="outline"
              aria-label="Next"
              onClick={() => setSelectedDate((d) => addDays(d, viewMode === "day" ? 1 : 7))}
            >
              <ChevronRight className="size-4" aria-hidden />
            </Button>
          </div>
        </div>

        <Button
          size="sm"
          onClick={() => {
            setEditingEvent(null);
            setEventDialogOpen(true);
          }}
        >
          <Plus className="size-4" aria-hidden />
          New event
        </Button>
      </div>

      {conflicts.length > 0 ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div className="grid gap-1">
            <p className="font-medium">Schedule conflict detected on {selectedDate}</p>
            {conflicts.map((c, i) => (
              <p key={i} className="text-xs">
                &ldquo;{c.first.title}&rdquo; overlaps with &ldquo;{c.second.title}&rdquo;.
              </p>
            ))}
          </div>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="grid gap-4 lg:col-span-2">
          {viewMode === "day" ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{formatDayHeading(selectedDate, timezone)}</CardTitle>
                <CardDescription>
                  {dayEvents.length} event{dayEvents.length === 1 ? "" : "s"} · {dayFixedTasks.length} fixed task
                  {dayFixedTasks.length === 1 ? "" : "s"} · {dayDeadlines.length} deadline
                  {dayDeadlines.length === 1 ? "" : "s"}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3">
                {dayEvents.length === 0 && dayFixedTasks.length === 0 && dayDeadlines.length === 0 ? (
                  <EmptyState
                    icon={CalendarIcon}
                    title="Clear schedule"
                    description="No events or deadlines on this day."
                  />
                ) : (
                  <ul className="grid gap-2">
                    {dayEvents.map((ev) => (
                      <li
                        key={ev.id}
                        className="flex items-start justify-between gap-2 rounded-lg border p-3 text-sm"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs text-muted-foreground">
                              {ev.is_all_day
                                ? "All day"
                                : `${formatTime(ev.start_at, timezone)}–${formatTime(ev.end_at, timezone)}`}
                            </span>
                            <span className="font-medium">{ev.title}</span>
                            <Badge variant="outline" className="text-[10px]">
                              {ev.source === "google" ? "Google" : "Event"}
                            </Badge>
                          </div>
                          {ev.location ? (
                            <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                              <MapPin className="size-3" aria-hidden />
                              {ev.location}
                            </p>
                          ) : null}
                        </div>
                        {ev.source === "local" ? (
                          <div className="flex shrink-0 gap-1">
                            <Button
                              size="icon-xs"
                              variant="ghost"
                              aria-label={`Edit ${ev.title}`}
                              onClick={() => {
                                setEditingEvent(ev);
                                setEventDialogOpen(true);
                              }}
                            >
                              <Pencil className="size-3.5 text-muted-foreground" aria-hidden />
                            </Button>
                            <Button
                              size="icon-xs"
                              variant="ghost"
                              aria-label={`Delete ${ev.title}`}
                              disabled={pendingKey === ev.id}
                              onClick={() => handleDeleteEvent(ev.id)}
                            >
                              <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" aria-hidden />
                            </Button>
                          </div>
                        ) : null}
                      </li>
                    ))}

                    {dayFixedTasks.map((t) => (
                      <li key={t.id} className="flex items-center justify-between gap-2 rounded-lg border bg-muted/30 p-3 text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs text-muted-foreground">
                            {formatTime(t.scheduled_start!, timezone)}
                          </span>
                          <span className="font-medium">{t.title}</span>
                          <Badge variant="secondary" className="text-[10px]">
                            Fixed task
                          </Badge>
                        </div>
                      </li>
                    ))}

                    {dayDeadlines.map((t) => (
                      <li key={`due-${t.id}`} className="flex items-center justify-between gap-2 rounded-lg border border-dashed p-2.5 text-xs">
                        <span className="font-medium">Deadline: {t.title}</span>
                        <span className="text-muted-foreground">{formatTime(t.due_at!, timezone)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-3">
              {visibleDates.map((d) => {
                const evs = events.filter((ev) => localDateKey(new Date(ev.start_at), timezone) === d);
                const dues = activeTasks.filter((t) => t.due_at && localDateKey(new Date(t.due_at), timezone) === d);
                return (
                  <Card key={d} className="py-3">
                    <CardContent className="grid gap-2">
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDate(d);
                            setViewMode("day");
                          }}
                          className="text-sm font-medium hover:underline"
                        >
                          {formatDayHeading(d, timezone)}
                        </button>
                        <span className="text-xs text-muted-foreground">
                          {evs.length} event{evs.length === 1 ? "" : "s"}
                          {dues.length > 0 ? ` · ${dues.length} due` : ""}
                        </span>
                      </div>
                      {evs.length > 0 ? (
                        <ul className="grid gap-1 text-xs">
                          {evs.map((ev) => (
                            <li key={ev.id} className="flex items-center gap-2">
                              <span className="font-mono text-muted-foreground">
                                {ev.is_all_day ? "All day" : formatTime(ev.start_at, timezone)}
                              </span>
                              <span className="truncate font-medium">{ev.title}</span>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="size-4" aria-hidden />
                Free time on {selectedDate}
              </CardTitle>
              <CardDescription>
                Open windows inside {preferences.dayStart}–{preferences.dayEnd} ({preferences.bufferMinutes}m buffer).
              </CardDescription>
            </CardHeader>
            <CardContent>
              {freeSlots.length === 0 ? (
                <p className="text-sm text-muted-foreground">No open free-time blocks left in this work window.</p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {freeSlots.map((s, idx) => {
                    const mins = Math.round((s.endMs - s.startMs) / 60_000);
                    return (
                      <li key={idx}>
                        <Badge variant="secondary" className="font-mono text-xs">
                          {formatTime(new Date(s.startMs).toISOString(), timezone)}–
                          {formatTime(new Date(s.endMs).toISOString(), timezone)} ({mins}m)
                        </Badge>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid content-start gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Bell className="size-4" aria-hidden />
                Reminders ({reminders.length})
              </CardTitle>
              <CardDescription>Scheduled, overdue, and follow-up reminders.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              <form onSubmit={handleAddReminder} className="grid gap-2">
                <Input
                  value={remTitle}
                  onChange={(e) => setRemTitle(e.target.value)}
                  placeholder="Remind me to…"
                  aria-label="Reminder title"
                  disabled={pending}
                />
                <div className="flex gap-2">
                  <Input
                    type="datetime-local"
                    value={remTime}
                    onChange={(e) => setRemTime(e.target.value)}
                    aria-label="Remind at"
                    disabled={pending}
                    className="flex-1 text-xs"
                  />
                  <Button type="submit" size="sm" disabled={pending || !remTitle.trim()}>
                    Add
                  </Button>
                </div>
              </form>

              {reminders.length === 0 ? (
                <p className="text-xs text-muted-foreground">No upcoming reminders.</p>
              ) : (
                <ul className="grid gap-2">
                  {reminders.map((r) => (
                    <li key={r.id} className="grid gap-1.5 rounded-md border p-2.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-medium">{r.title}</span>
                        <Badge variant={r.reminder_type === "overdue" ? "destructive" : "outline"} className="text-[10px] capitalize">
                          {r.reminder_type.replace("_", " ")}
                        </Badge>
                      </div>
                      <span className="text-muted-foreground">{formatShortDue(r.remind_at, timezone)}</span>
                      <div className="flex gap-1.5 pt-1">
                        <Button
                          size="xs"
                          variant="outline"
                          disabled={pending}
                          onClick={() =>
                            startTransition(async () => {
                              const res = await snoozeReminderAction(r.id, "1h");
                              if (!res.ok) toast.error(res.error);
                              else toast.success("Snoozed 1 hour.");
                            })
                          }
                        >
                          +1h
                        </Button>
                        <Button
                          size="xs"
                          variant="ghost"
                          disabled={pending}
                          onClick={() =>
                            startTransition(async () => {
                              const res = await dismissReminderAction(r.id);
                              if (!res.ok) toast.error(res.error);
                              else toast.success("Dismissed.");
                            })
                          }
                        >
                          Dismiss
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Link2 className="size-4" aria-hidden />
                Google Calendar
              </CardTitle>
              <CardDescription>
                Read-only pull sync. External events are never modified without permission.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 text-xs">
              {!googleConfigured ? (
                <p className="text-muted-foreground">
                  Add <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> to{" "}
                  <code>.env.local</code> to enable Google Calendar OAuth.
                </p>
              ) : isConnected ? (
                <>
                  <div className="flex items-center gap-2">
                    <Badge variant="default">Connected</Badge>
                    {googleIntegration?.last_synced_at ? (
                      <span className="text-muted-foreground">
                        Synced {formatShortDue(googleIntegration.last_synced_at, timezone)}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex gap-2">
                    <Button size="xs" variant="outline" disabled={pending} onClick={handleSyncGoogle}>
                      {pendingKey === "sync" ? (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden />
                      ) : (
                        <RefreshCw className="size-3.5" aria-hidden />
                      )}
                      Sync now
                    </Button>
                    <Button size="xs" variant="ghost" disabled={pending} onClick={handleDisconnectGoogle}>
                      <Unlink className="size-3.5" aria-hidden />
                      Disconnect
                    </Button>
                  </div>
                </>
              ) : (
                <Button size="sm" variant="outline" asChild>
                  <a href="/api/integrations/google-calendar/connect">Connect Google Calendar</a>
                </Button>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {eventDialogOpen ? (
        <EventFormDialog
          key={editingEvent?.id ?? `new-${selectedDate}`}
          open={eventDialogOpen}
          onOpenChange={setEventDialogOpen}
          categories={categories}
          event={editingEvent}
          defaultDate={selectedDate}
        />
      ) : null}
    </div>
  );
}
