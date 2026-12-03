import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { ArrowRight, CalendarClock, Inbox, ListTodo, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/page";
import { QuickCaptureBar } from "@/features/inbox/components/quick-capture-bar";
import { TodayTaskList } from "@/features/dashboard/components/today-task-list";
import { requireUser } from "@/services/profile";
import { listTasks } from "@/services/tasks";
import { countUnprocessedInbox } from "@/services/inbox";
import { formatLongDate, formatShortDue, greetingFor, localDateKey } from "@/lib/dates";

export const metadata: Metadata = { title: "Today" };

export default function TodayPage() {
  return (
    <div className="grid gap-6">
      <Suspense fallback={<TodaySkeleton />}>
        <TodayContent />
      </Suspense>
    </div>
  );
}

async function TodayContent() {
  await connection();
  const [user, allTasks, inboxCount] = await Promise.all([
    requireUser(),
    listTasks(),
    countUnprocessedInbox(),
  ]);

  const now = new Date();
  const nowIso = now.toISOString();
  const todayKey = localDateKey(now, user.timezone);
  const firstName = user.displayName?.split(" ")[0];

  const activeTasks = allTasks.filter((t) =>
    ["inbox", "pending", "in_progress", "waiting"].includes(t.status),
  );

  const needsAttention = activeTasks.filter((t) => {
    if (!t.due_at) return false;
    const due = new Date(t.due_at);
    return due.getTime() < now.getTime() || localDateKey(due, user.timezone) === todayKey;
  });

  const priorities = activeTasks
    .filter((t) => t.priority === "urgent" || t.priority === "high")
    .slice(0, 5);

  const fixedToday = activeTasks
    .filter(
      (t) =>
        t.scheduling_type === "fixed" &&
        t.scheduled_start &&
        localDateKey(new Date(t.scheduled_start), user.timezone) === todayKey,
    )
    .sort((a, b) => (a.scheduled_start ?? "").localeCompare(b.scheduled_start ?? ""));

  return (
    <>
      <section aria-labelledby="greeting" className="grid gap-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-sm text-muted-foreground">{formatLongDate(now, user.timezone)}</p>
            <h1 id="greeting" className="text-2xl font-semibold tracking-tight md:text-3xl">
              {greetingFor(now, user.timezone)}
              {firstName ? `, ${firstName}` : ""}.
            </h1>
          </div>
          {inboxCount > 0 ? (
            <Button variant="outline" size="sm" asChild>
              <Link href="/inbox">
                <Inbox className="size-4" aria-hidden />
                {inboxCount} in Inbox
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </Button>
          ) : null}
        </div>
        <QuickCaptureBar placeholder="Quick capture to Inbox…" />
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="md:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Star className="size-4" aria-hidden /> Today&apos;s priorities
              </CardTitle>
              <CardDescription>
                High and urgent responsibilities. Automatic daily plan scheduling arrives in Phase 2.
              </CardDescription>
            </div>
            <Button variant="ghost" size="xs" asChild>
              <Link href="/tasks">
                All tasks <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {priorities.length === 0 ? (
              <EmptyState
                icon={ListTodo}
                title="No high-priority tasks"
                description="Mark important responsibilities as High or Urgent, or capture something new above."
              />
            ) : (
              <TodayTaskList
                tasks={priorities}
                timezone={user.timezone}
                nowIso={nowIso}
                emptyText="No high-priority tasks."
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ListTodo className="size-4" aria-hidden /> Needs attention
              {needsAttention.length > 0 ? (
                <Badge variant="secondary">{needsAttention.length}</Badge>
              ) : null}
            </CardTitle>
            <CardDescription>Overdue and due today.</CardDescription>
          </CardHeader>
          <CardContent>
            <TodayTaskList
              tasks={needsAttention}
              timezone={user.timezone}
              nowIso={nowIso}
              emptyText="Nothing overdue or due today."
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarClock className="size-4" aria-hidden /> Fixed today
            </CardTitle>
            <CardDescription>Time-anchored commitments for today.</CardDescription>
          </CardHeader>
          <CardContent>
            {fixedToday.length === 0 ? (
              <p className="text-sm text-muted-foreground">No fixed commitments scheduled today.</p>
            ) : (
              <ul className="grid gap-2">
                {fixedToday.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
                    <span className="truncate font-medium">{t.title}</span>
                    {t.scheduled_start ? (
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatShortDue(t.scheduled_start, user.timezone, now)}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function TodaySkeleton() {
  return (
    <div className="grid gap-6" aria-hidden>
      <div className="grid gap-2">
        <div className="h-4 w-36 animate-pulse rounded bg-muted" />
        <div className="h-8 w-56 animate-pulse rounded bg-muted" />
      </div>
      <div className="h-10 animate-pulse rounded-md bg-muted" />
      <div className="h-44 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
