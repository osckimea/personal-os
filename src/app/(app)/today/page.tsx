import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { CalendarClock, ListTodo, Star } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/page";
import { requireUser } from "@/services/profile";
import { formatLongDate, greetingFor } from "@/lib/dates";

export const metadata: Metadata = { title: "Today" };

export default function TodayPage() {
  return (
    <div className="grid gap-6">
      <Suspense fallback={<GreetingSkeleton />}>
        <Greeting />
      </Suspense>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Star className="size-4" aria-hidden /> Today&apos;s priorities
            </CardTitle>
            <CardDescription>The few things that matter most today.</CardDescription>
          </CardHeader>
          <CardContent>
            <EmptyState
              icon={ListTodo}
              title="No plan yet"
              description="Once you start capturing tasks, Personal OS will prepare your daily plan here automatically."
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ListTodo className="size-4" aria-hidden /> Needs attention
            </CardTitle>
            <CardDescription>Overdue and due-soon responsibilities.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">Nothing outstanding.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarClock className="size-4" aria-hidden /> Upcoming
            </CardTitle>
            <CardDescription>Fixed commitments for today.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">No events scheduled.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

async function Greeting() {
  await connection();
  const user = await requireUser();
  const now = new Date();
  const firstName = user.displayName?.split(" ")[0];

  return (
    <section aria-labelledby="greeting">
      <p className="text-sm text-muted-foreground">{formatLongDate(now, user.timezone)}</p>
      <h1 id="greeting" className="text-2xl font-semibold tracking-tight md:text-3xl">
        {greetingFor(now, user.timezone)}
        {firstName ? `, ${firstName}` : ""}.
      </h1>
    </section>
  );
}

function GreetingSkeleton() {
  return (
    <div className="grid gap-2" aria-hidden>
      <div className="h-4 w-36 animate-pulse rounded bg-muted" />
      <div className="h-8 w-56 animate-pulse rounded bg-muted" />
    </div>
  );
}
