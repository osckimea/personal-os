import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { PageHeader } from "@/components/page";
import { TasksWorkspace } from "@/features/tasks/components/tasks-workspace";
import { listTasks } from "@/services/tasks";
import { listProjects } from "@/services/projects";
import { listCategories } from "@/services/categories";
import { requireUser } from "@/services/profile";

export const metadata: Metadata = { title: "Tasks & Projects" };

export default function TasksPage() {
  return (
    <>
      <PageHeader title="Tasks & Projects" description="Everything you need to do, in one place." />
      <Suspense fallback={<div className="h-72 animate-pulse rounded-xl bg-muted" aria-hidden />}>
        <TasksContent />
      </Suspense>
    </>
  );
}

async function TasksContent() {
  await connection();
  const [user, tasks, projects, categories] = await Promise.all([
    requireUser(),
    listTasks(),
    listProjects(),
    listCategories(),
  ]);

  return (
    <TasksWorkspace
      tasks={tasks}
      projects={projects}
      categories={categories}
      timezone={user.timezone}
    />
  );
}
