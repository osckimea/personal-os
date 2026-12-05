import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { PageHeader } from "@/components/page";
import { GoalsWorkspace } from "@/features/goals/components/goals-workspace";
import { requireUser } from "@/services/profile";
import { listGoals } from "@/services/goals";
import { getWeeklySummary, listHabits } from "@/services/habits";
import { listCategories } from "@/services/categories";
import { localDateKey } from "@/lib/dates";

export const metadata: Metadata = { title: "Goals & Habits" };

export default function GoalsPage() {
  return (
    <>
      <PageHeader
        title="Goals & Habits"
        description="Long-term objectives, milestones, daily routines, and weekly reflection."
      />
      <Suspense fallback={<div className="h-72 animate-pulse rounded-xl bg-muted" aria-hidden />}>
        <GoalsContent />
      </Suspense>
    </>
  );
}

async function GoalsContent() {
  await connection();
  const [user, goals, habits, weeklySummary, categories] = await Promise.all([
    requireUser(),
    listGoals(),
    listHabits(),
    getWeeklySummary(),
    listCategories(),
  ]);

  const todayKey = localDateKey(new Date(), user.timezone);

  return (
    <GoalsWorkspace
      goals={goals}
      habits={habits}
      weeklySummary={weeklySummary}
      categories={categories}
      todayKey={todayKey}
    />
  );
}
