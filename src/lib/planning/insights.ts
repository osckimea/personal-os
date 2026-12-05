import { shiftIsoDate } from "@/lib/habits";

export type ProactiveInsight = {
  id: string;
  kind: "repeatedly_deferred" | "stale_inbox" | "approaching_goal" | "slipping_habit";
  title: string;
  detail: string;
  href: string;
  taskId?: string;
};

export type DetectInsightsInput = {
  now: Date;
  todayKey: string;
  tasks: Array<{ id: string; title: string; status: string; defer_count: number }>;
  inboxItems: Array<{ id: string; content: string; status: string; created_at: string }>;
  goals: Array<{
    id: string;
    title: string;
    status: string;
    target_date: string | null;
    milestones: Array<{ completed_at: string | null }>;
  }>;
  habits: Array<{
    id: string;
    title: string;
    is_active: boolean;
    created_at: string;
    stats: { statusByDate: Record<string, string> };
  }>;
};

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

/**
 * Pure deterministic detector for neglected responsibilities.
 * Returns at most 6 high-signal items to avoid cluttering /today.
 */
export function detectNeglectedResponsibilities(input: DetectInsightsInput): ProactiveInsight[] {
  const { now, todayKey, tasks, inboxItems, goals, habits } = input;
  const nowMs = now.getTime();
  const insights: ProactiveInsight[] = [];

  // 1. Repeatedly deferred tasks (defer_count >= 2 and still open)
  const deferred = tasks
    .filter((t) => t.defer_count >= 2 && !["completed", "cancelled"].includes(t.status))
    .sort((a, b) => b.defer_count - a.defer_count)
    .slice(0, 3);

  for (const t of deferred) {
    insights.push({
      id: `def-${t.id}`,
      kind: "repeatedly_deferred",
      title: t.title,
      detail: `Deferred ${t.defer_count} times — break it down, schedule a follow-up, or let it go.`,
      href: "/tasks",
      taskId: t.id,
    });
  }

  // 2. Stale unprocessed inbox items (> 48h old)
  const staleInbox = inboxItems.filter(
    (i) =>
      ["unprocessed", "needs_clarification"].includes(i.status) &&
      nowMs - new Date(i.created_at).getTime() >= 48 * HOUR_MS,
  );
  if (staleInbox.length > 0) {
    insights.push({
      id: "stale-inbox",
      kind: "stale_inbox",
      title: `${staleInbox.length} inbox ${staleInbox.length === 1 ? "item" : "items"} waiting 2+ days`,
      detail: "Spend 2 minutes sorting or archiving older captures so nothing slips.",
      href: "/inbox",
    });
  }

  // 3. Active goals with target_date within 14 days and incomplete milestones
  const twoWeeksOut = shiftIsoDate(todayKey, 14);
  for (const g of goals) {
    if (g.status !== "active" || !g.target_date) continue;
    const incomplete = g.milestones.filter((m) => !m.completed_at).length;
    if (g.target_date <= twoWeeksOut && (g.milestones.length === 0 || incomplete > 0)) {
      insights.push({
        id: `goal-${g.id}`,
        kind: "approaching_goal",
        title: `Goal approaching: ${g.title}`,
        detail: `Target date ${g.target_date}${incomplete > 0 ? ` · ${incomplete} milestone${incomplete === 1 ? "" : "s"} left` : ""}.`,
        href: "/goals",
      });
      break;
    }
  }

  // 4. Active habits older than 3 days with zero check-ins in the last 3 days
  const last3Days = [todayKey, shiftIsoDate(todayKey, -1), shiftIsoDate(todayKey, -2)];
  for (const h of habits) {
    if (!h.is_active) continue;
    if (nowMs - new Date(h.created_at).getTime() < 3 * DAY_MS) continue;
    const anyRecent = last3Days.some((d) => h.stats.statusByDate[d] === "done" || h.stats.statusByDate[d] === "skipped");
    if (!anyRecent) {
      insights.push({
        id: `habit-${h.id}`,
        kind: "slipping_habit",
        title: `Habit paused: ${h.title}`,
        detail: "No check-ins in the last 3 days. Restart with a small step today.",
        href: "/goals",
      });
      break;
    }
  }

  return insights.slice(0, 6);
}
