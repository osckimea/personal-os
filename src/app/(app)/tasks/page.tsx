import type { Metadata } from "next";
import { CheckSquare } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page";

export const metadata: Metadata = { title: "Tasks & Projects" };

export default function TasksPage() {
  return (
    <>
      <PageHeader title="Tasks & Projects" description="Everything you need to do, in one place." />
      <EmptyState
        icon={CheckSquare}
        title="No tasks yet"
        description="Task management — subtasks, deadlines, recurring tasks and projects — is coming in the next phase."
      />
    </>
  );
}
