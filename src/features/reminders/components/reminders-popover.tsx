"use client";

import { useTransition } from "react";
import Link from "next/link";
import { Bell, Check, Clock } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatShortDue } from "@/lib/dates";
import type { ReminderRow } from "@/services/reminders";
import { dismissReminderAction, snoozeReminderAction } from "@/features/calendar/actions";

type Props = {
  reminders: ReminderRow[];
  timezone: string;
};

export function RemindersPopover({ reminders, timezone }: Props) {
  const [pending, startTransition] = useTransition();
  const count = reminders.length;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="icon-sm" variant="ghost" aria-label="Reminders" className="relative">
          <Bell className="size-4" aria-hidden />
          {count > 0 ? (
            <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-medium text-primary-foreground">
              {count > 9 ? "9+" : count}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-medium">Reminders</span>
          <Link href="/calendar" className="text-xs text-muted-foreground hover:text-foreground hover:underline">
            Manage all
          </Link>
        </div>

        {reminders.length === 0 ? (
          <p className="py-4 text-center text-xs text-muted-foreground">No active reminders.</p>
        ) : (
          <ul className="grid max-h-72 gap-2 overflow-y-auto">
            {reminders.slice(0, 8).map((r) => (
              <li key={r.id} className="grid gap-1 rounded-md border p-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-medium">{r.title}</span>
                  <Badge variant={r.reminder_type === "overdue" ? "destructive" : "outline"} className="text-[10px] capitalize">
                    {r.reminder_type.replace("_", " ")}
                  </Badge>
                </div>
                <span className="text-muted-foreground">{formatShortDue(r.remind_at, timezone)}</span>
                <div className="mt-1 flex gap-1.5">
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={pending}
                    onClick={() =>
                      startTransition(async () => {
                        const res = await snoozeReminderAction(r.id, "1h");
                        if (!res.ok) toast.error(res.error);
                        else toast.success("Snoozed 1 hour.");
                      })
                    }
                  >
                    <Clock className="size-3" aria-hidden />
                    +1h
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    disabled={pending}
                    onClick={() =>
                      startTransition(async () => {
                        const res = await dismissReminderAction(r.id);
                        if (!res.ok) toast.error(res.error);
                        else toast.success("Dismissed.");
                      })
                    }
                  >
                    <Check className="size-3" aria-hidden />
                    Dismiss
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
