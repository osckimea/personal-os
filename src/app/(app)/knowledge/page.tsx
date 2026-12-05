import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { PageHeader } from "@/components/page";
import { KnowledgeWorkspace } from "@/features/knowledge/components/knowledge-workspace";
import { requireUser } from "@/services/profile";
import { listNotes } from "@/services/notes";
import { listCategories } from "@/services/categories";

export const metadata: Metadata = { title: "Knowledge" };

export default function KnowledgePage() {
  return (
    <>
      <PageHeader title="Knowledge" description="Notes, ideas, saved references, and universal search." />
      <Suspense fallback={<div className="h-72 animate-pulse rounded-xl bg-muted" aria-hidden />}>
        <KnowledgeContent />
      </Suspense>
    </>
  );
}

async function KnowledgeContent() {
  await connection();
  const [user, notes, categories] = await Promise.all([
    requireUser(),
    listNotes(),
    listCategories(),
  ]);

  return <KnowledgeWorkspace notes={notes} categories={categories} timezone={user.timezone} />;
}
