import type { Metadata } from "next";
import { Library } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page";

export const metadata: Metadata = { title: "Knowledge" };

export default function KnowledgePage() {
  return (
    <>
      <PageHeader title="Knowledge" description="Notes, ideas and saved references." />
      <EmptyState
        icon={Library}
        title="No notes yet"
        description="Notes, ideas, references and search are planned for a later phase."
      />
    </>
  );
}
