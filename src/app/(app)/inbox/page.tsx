import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { PageHeader } from "@/components/page";
import { InboxView } from "@/features/inbox/components/inbox-view";
import { listInboxItems } from "@/services/inbox";
import { listCategories } from "@/services/categories";
import { listProjects } from "@/services/projects";
import { requireUser } from "@/services/profile";

export const metadata: Metadata = { title: "Inbox" };

export default function InboxPage() {
  return (
    <>
      <PageHeader
        title="Inbox"
        description="Capture anything. Sort it now or later — your original words are always kept."
      />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" aria-hidden />}>
        <InboxContent />
      </Suspense>
    </>
  );
}

async function InboxContent() {
  await connection();
  const [user, items, categories, projects] = await Promise.all([
    requireUser(),
    listInboxItems("all"),
    listCategories(),
    listProjects(),
  ]);

  return (
    <InboxView
      items={items}
      categories={categories}
      projects={projects}
      timezone={user.timezone}
    />
  );
}
