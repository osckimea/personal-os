"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowRight, BellPlus, Eye, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ProactiveInsight } from "@/lib/planning/insights";
import { createReminderAction } from "@/features/calendar/actions";
import { cancelTaskAction } from "@/features/planning/actions";

export function ProactiveInsightsCard({ insights }: { insights: ProactiveInsight[] }) {
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();

  const visible = insights.filter((i) => !dismissed.includes(i.id));
  if (visible.length === 0) return null;

  function scheduleFollowUp(insight: ProactiveInsight) {
    startTransition(async () => {
      const tomorrowIso = new Date(new Date().getTime() + 24 * 3_600_000).toISOString();
      const res = await createReminderAction({
        title: `Follow up: ${insight.title}`,
        remindAt: tomorrowIso,
        reminderType: "follow_up",
        taskId: insight.taskId ?? null,
        eventId: null,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setDismissed((prev) => [...prev, insight.id]);
      toast.success("Follow-up reminder scheduled for tomorrow.");
    });
  }

  function cancelDeferred(insight: ProactiveInsight) {
    if (!insight.taskId) return;
    startTransition(async () => {
      const res = await cancelTaskAction(insight.taskId!);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setDismissed((prev) => [...prev, insight.id]);
      toast.success("Task cancelled.");
    });
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Eye className="size-4 text-muted-foreground" aria-hidden />
          Needs a fresh look
          <Badge variant="secondary">{visible.length}</Badge>
        </CardTitle>
        <CardDescription>
          Responsibilities that may be slipping through the cracks.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-2">
          {visible.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2.5 text-sm"
            >
              <div className="min-w-0 flex-1">
                <p className="font-medium">{item.title}</p>
                <p className="text-xs text-muted-foreground">{item.detail}</p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {item.kind === "repeatedly_deferred" && item.taskId ? (
                  <>
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={pending}
                      onClick={() => scheduleFollowUp(item)}
                    >
                      <BellPlus className="size-3.5" aria-hidden />
                      Remind tomorrow
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      disabled={pending}
                      onClick={() => cancelDeferred(item)}
                    >
                      <XCircle className="size-3.5" aria-hidden />
                      Cancel
                    </Button>
                  </>
                ) : (
                  <Button size="xs" variant="outline" asChild>
                    <Link href={item.href}>
                      Review <ArrowRight className="size-3.5" aria-hidden />
                    </Link>
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
