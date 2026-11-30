import type { Metadata } from "next";
import { Inbox } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page";

export const metadata: Metadata = { title: "Inbox" };

export default function InboxPage() {
  return (
    <>
      <PageHeader title="Inbox" description="Capture anything. Sort it later — or let Personal OS sort it for you." />
      <EmptyState
        icon={Inbox}
        title="Your inbox is empty"
        description="Quick capture arrives in the next phase. Everything you capture will land here first, with your original words preserved."
      />
    </>
  );
}
