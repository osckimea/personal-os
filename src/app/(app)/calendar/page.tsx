import type { Metadata } from "next";
import { CalendarDays } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page";

export const metadata: Metadata = { title: "Calendar" };

export default function CalendarPage() {
  return (
    <>
      <PageHeader title="Calendar" description="Fixed commitments and the time around them." />
      <EmptyState
        icon={CalendarDays}
        title="No events yet"
        description="The calendar view and Google Calendar sync are planned for a later phase."
      />
    </>
  );
}
