import { localDateKey } from "@/lib/dates";
import type { PlanningTask } from "./types";

export type RankedTask = {
  task: PlanningTask;
  score: number;
  reason: string;
};

const PRIORITY_SCORE: Record<PlanningTask["priority"], number> = {
  urgent: 80,
  high: 50,
  normal: 20,
  low: 5,
};

const DAY_MS = 86_400_000;

/**
 * Multi-factor transparent ranking across deadline, priority/importance,
 * postponement age, project context, recurrence, and duration.
 */
export function rankFlexibleTasks(
  tasks: PlanningTask[],
  planDate: string,
  timeZone: string,
  now: Date,
): RankedTask[] {
  const nowMs = now.getTime();

  return tasks
    .map((task) => {
      let score = PRIORITY_SCORE[task.priority] ?? 20;
      const tags: string[] = [];

      // 1. Deadline proximity & urgency
      if (task.dueAt) {
        const dueMs = new Date(task.dueAt).getTime();
        const dueKey = localDateKey(new Date(dueMs), timeZone);
        if (dueMs < nowMs || dueKey < planDate) {
          score += 120;
          tags.push("Overdue");
        } else if (dueKey === planDate) {
          score += 90;
          tags.push("Due today");
        } else {
          const daysAway = (dueMs - nowMs) / DAY_MS;
          if (daysAway <= 2) {
            score += 55;
            tags.push("Due soon");
          } else if (daysAway <= 7) {
            score += 25;
            tags.push("Due this week");
          }
        }
      }

      // 2. Priority label
      if (task.priority === "urgent") tags.push("Urgent");
      else if (task.priority === "high") tags.push("High priority");

      // 3. Age & repeated postponement
      if (task.deferCount > 0) {
        score += Math.min(task.deferCount * 12, 36);
        tags.push(`Deferred ×${task.deferCount}`);
      }
      const ageDays = (nowMs - new Date(task.createdAt).getTime()) / DAY_MS;
      if (ageDays >= 7 && task.deferCount === 0) {
        score += 10;
      }

      // 4. Context & recurrence
      if (task.projectId) score += 10;
      if (task.hasRecurrence) {
        score += 10;
        if (tags.length === 0) tags.push("Recurring");
      }

      // 5. Quick-win tie-breaker
      if (task.estimatedMinutes && task.estimatedMinutes <= 30) {
        score += 5;
      }

      const reason = tags.length > 0 ? tags.slice(0, 3).join(" · ") : "Fits your available time";
      return { task, score, reason };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.task.dueAt && b.task.dueAt) return a.task.dueAt.localeCompare(b.task.dueAt);
      if (a.task.dueAt) return -1;
      if (b.task.dueAt) return 1;
      return a.task.createdAt.localeCompare(b.task.createdAt);
    });
}
