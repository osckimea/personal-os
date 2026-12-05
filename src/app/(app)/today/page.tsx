import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { ArrowRight, Inbox, ListTodo } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { QuickCaptureBar } from "@/features/inbox/components/quick-capture-bar";
import { TodayTaskList } from "@/features/dashboard/components/today-task-list";
import { ProactiveInsightsCard } from "@/features/dashboard/components/proactive-insights-card";
import { DailyPlanPanel } from "@/features/planning/components/daily-plan-panel";
import { requireUser } from "@/services/profile";
import { listTasks } from "@/services/tasks";
import { listInboxItems } from "@/services/inbox";
import { listGoals } from "@/services/goals";
import { listHabits } from "@/services/habits";
import { getDailyPlanView } from "@/services/planning";
import { detectNeglectedResponsibilities } from "@/lib/planning/insights";
import { formatLongDate, greetingFor, localDateKey } from "@/lib/dates";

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
  const [user, allTasks, inboxItems, goals, habits, planView] = await Promise.all([
    requireUser(),
    listTasks(),
    listInboxItems("unprocessed"),
    listGoals(),
    listHabits(),
    getDailyPlanView(),
  ]);

  const now = new Date();
  const nowIso = now.toISOString();
  const todayKey = localDateKey(now, user.timezone);
  const firstName = user.displayName?.split(" ")[0];
  const inboxCount = inboxItems.length;

  const activeTasks = allTasks.filter((t) =>
    ["inbox", "pending", "in_progress", "waiting"].includes(t.status),
  );

  const needsAttention = activeTasks.filter((t) => {
    if (!t.due_at) return false;
    const due = new Date(t.due_at);
    return due.getTime() < now.getTime() || localDateKey(due, user.timezone) === todayKey;
  });

  const insights = detectNeglectedResponsibilities({
    now,
    todayKey,
    tasks: allTasks,
    inboxItems,
    goals,
    habits,
  });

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

      <DailyPlanPanel view={planView} />

      <ProactiveInsightsCard insights={insights} />

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <ListTodo className="size-4" aria-hidden /> Needs attention
              {needsAttention.length > 0 ? (
                <Badge variant="secondary">{needsAttention.length}</Badge>
              ) : null}
            </CardTitle>
            <CardDescription>Overdue and due today.</CardDescription>
          </div>
          <Button variant="ghost" size="xs" asChild>
            <Link href="/tasks">
              All tasks <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </Button>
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
      <div className="h-64 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
