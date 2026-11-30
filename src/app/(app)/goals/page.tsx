import type { Metadata } from "next";
import { Target } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page";

export const metadata: Metadata = { title: "Goals & Habits" };

export default function GoalsPage() {
  return (
    <>
      <PageHeader title="Goals & Habits" description="Long-term objectives, milestones and routines." />
      <EmptyState
        icon={Target}
        title="No goals yet"
        description="Goals, milestones and habit tracking are planned for a later phase."
      />
    </>
  );
}
