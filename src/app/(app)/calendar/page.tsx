import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { PageHeader } from "@/components/page";
import { CalendarWorkspace } from "@/features/calendar/components/calendar-workspace";
import { requireUser } from "@/services/profile";
import { getGoogleCalendarIntegration, listEvents } from "@/services/events";
import { listTasks } from "@/services/tasks";
import { listReminders } from "@/services/reminders";
import { listCategories } from "@/services/categories";
import { parsePlanningPreferences } from "@/lib/planning/preferences";
import { isGoogleCalendarConfigured } from "@/lib/google/calendar";
import { localDateKey } from "@/lib/dates";

export const metadata: Metadata = { title: "Calendar" };

export default function CalendarPage() {
  return (
    <>
      <PageHeader title="Calendar" description="Fixed commitments, free time, and reminders." />
      <Suspense fallback={<div className="h-72 animate-pulse rounded-xl bg-muted" aria-hidden />}>
        <CalendarContent />
      </Suspense>
    </>
  );
}

async function CalendarContent() {
  await connection();
  const [user, events, tasks, reminders, categories, googleIntegration] = await Promise.all([
    requireUser(),
    listEvents(),
    listTasks(),
    listReminders(),
    listCategories(),
    getGoogleCalendarIntegration(),
  ]);

  const initialDate = localDateKey(new Date(), user.timezone);
  const preferences = parsePlanningPreferences(user.preferences);

  return (
    <CalendarWorkspace
      initialDate={initialDate}
      timezone={user.timezone}
      preferences={preferences}
      events={events}
      tasks={tasks}
      reminders={reminders}
      categories={categories}
      googleIntegration={googleIntegration}
      googleConfigured={isGoogleCalendarConfigured()}
    />
  );
}
