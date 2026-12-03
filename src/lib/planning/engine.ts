import { localDateKey } from "@/lib/dates";
import { computeFreeSlots, computeWorkWindow, detectFixedConflicts } from "./slots";
import { rankFlexibleTasks } from "./ranking";
import type {
  FixedBlock,
  GeneratePlanInput,
  GeneratedDailyPlan,
  PlannedItem,
  TimeInterval,
} from "./types";

const ACTIVE_STATUSES = new Set(["inbox", "pending", "in_progress", "waiting", "deferred"]);

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/**
 * Pure deterministic daily planning engine.
 *
 * 1. Places all fixed events & fixed-time tasks for `planDate` without moving them.
 * 2. Detects any overlapping fixed commitments.
 * 3. Computes free time slots and enforces the `maxAllocatedPercent` capacity cap
 *    so unallocated buffer time is always preserved.
 * 4. Ranks flexible tasks across deadline, priority, postponement, context, and duration.
 * 5. Fits top-ranked flexible tasks into free slots without overlaps.
 * 6. Marks up to `maxDailyPriorities` scheduled tasks as daily priorities.
 */
export function generateDailyPlan(input: GeneratePlanInput): GeneratedDailyPlan {
  const { planDate, timeZone, now, preferences, tasks, events } = input;
  const activeTasks = tasks.filter((t) => ACTIVE_STATUSES.has(t.status));

  const fixedBlocks: FixedBlock[] = [];
  const fixedItems: PlannedItem[] = [];
  const flexibleCandidates = [];

  // 1. Collect fixed calendar events falling on planDate
  for (const ev of events) {
    if (ev.isAllDay) continue;
    const startMs = new Date(ev.startAt).getTime();
    const endMs = new Date(ev.endAt).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) continue;
    if (localDateKey(new Date(startMs), timeZone) !== planDate && localDateKey(new Date(endMs - 1), timeZone) !== planDate) {
      continue;
    }
    fixedBlocks.push({ kind: "event", id: ev.id, title: ev.title, startMs, endMs });
    fixedItems.push({
      taskId: null,
      eventId: ev.id,
      title: ev.title,
      kind: "event",
      position: 0,
      scheduledStart: new Date(startMs).toISOString(),
      scheduledEnd: new Date(endMs).toISOString(),
      isPriority: false,
      schedulingReason: "Fixed calendar event",
      origin: "rule",
    });
  }

  // 2. Partition tasks into fixed-for-today vs flexible candidates
  for (const task of activeTasks) {
    if (task.schedulingType === "fixed" && task.scheduledStart) {
      const startMs = new Date(task.scheduledStart).getTime();
      if (!Number.isNaN(startMs) && localDateKey(new Date(startMs), timeZone) === planDate) {
        const durationMin = task.estimatedMinutes ?? preferences.defaultTaskMinutes;
        const endMs = task.scheduledEnd
          ? new Date(task.scheduledEnd).getTime()
          : startMs + durationMin * 60_000;
        const safeEndMs = endMs > startMs ? endMs : startMs + durationMin * 60_000;

        fixedBlocks.push({ kind: "task", id: task.id, title: task.title, startMs, endMs: safeEndMs });
        fixedItems.push({
          taskId: task.id,
          eventId: null,
          title: task.title,
          kind: "fixed_task",
          position: 0,
          scheduledStart: new Date(startMs).toISOString(),
          scheduledEnd: new Date(safeEndMs).toISOString(),
          isPriority: task.priority === "urgent" || task.priority === "high",
          schedulingReason: "Fixed commitment",
          origin: "rule",
        });
        continue;
      }
      // Fixed task scheduled on a different day is skipped for today.
      continue;
    }
    flexibleCandidates.push(task);
  }

  // 3. Detect conflicts among fixed commitments
  const conflicts = detectFixedConflicts(fixedBlocks);

  // 4. Compute work window, free slots, and capacity budget
  const workWindow = computeWorkWindow(planDate, preferences, timeZone, now);
  const workWindowMinutes = Math.max(0, Math.round((workWindow.endMs - workWindow.startMs) / 60_000));
  const { freeSlots, fixedOverlapMinutes } = computeFreeSlots(
    workWindow,
    fixedBlocks,
    preferences.bufferMinutes,
  );

  const availableMinutes = freeSlots.reduce(
    (sum, s) => sum + Math.floor((s.endMs - s.startMs) / 60_000),
    0,
  );
  const capacityBudgetMinutes = Math.floor(
    availableMinutes * (preferences.maxAllocatedPercent / 100),
  );

  // 5. Rank flexible tasks and fit them into free slots within capacity budget
  const ranked = rankFlexibleTasks(flexibleCandidates, planDate, timeZone, now);
  const remainingSlots: TimeInterval[] = freeSlots.map((s) => ({ ...s }));
  const bufferMs = preferences.bufferMinutes * 60_000;

  const scheduledFlexible: PlannedItem[] = [];
  const unscheduledTaskIds: string[] = [];
  let scheduledFlexibleMinutes = 0;

  for (const entry of ranked) {
    const durationMin = entry.task.estimatedMinutes ?? preferences.defaultTaskMinutes;
    const durationMs = durationMin * 60_000;

    if (scheduledFlexibleMinutes + durationMin > capacityBudgetMinutes) {
      unscheduledTaskIds.push(entry.task.id);
      continue;
    }

    const slotIdx = remainingSlots.findIndex((s) => s.endMs - s.startMs >= durationMs);
    if (slotIdx === -1) {
      unscheduledTaskIds.push(entry.task.id);
      continue;
    }

    const slot = remainingSlots[slotIdx];
    const startMs = slot.startMs;
    const endMs = startMs + durationMs;

    // Advance slot start past this task + buffer
    const nextStart = endMs + bufferMs;
    if (nextStart >= slot.endMs) {
      remainingSlots.splice(slotIdx, 1);
    } else {
      remainingSlots[slotIdx] = { startMs: nextStart, endMs: slot.endMs };
    }

    scheduledFlexibleMinutes += durationMin;
    scheduledFlexible.push({
      taskId: entry.task.id,
      eventId: null,
      title: entry.task.title,
      kind: "flexible_task",
      position: 0,
      scheduledStart: new Date(startMs).toISOString(),
      scheduledEnd: new Date(endMs).toISOString(),
      isPriority: false,
      schedulingReason: entry.reason,
      origin: "rule",
    });
  }

  // 6. Mark up to maxDailyPriorities top-ranked flexible tasks as daily priorities
  const alreadyPriorities = fixedItems.filter((i) => i.isPriority).length;
  let remainingPrioritySlots = Math.max(0, preferences.maxDailyPriorities - alreadyPriorities);
  for (const item of scheduledFlexible) {
    if (remainingPrioritySlots <= 0) break;
    item.isPriority = true;
    remainingPrioritySlots -= 1;
  }

  // 7. Merge & sort chronologically, assigning sequential positions
  const combined = [...fixedItems, ...scheduledFlexible].sort((a, b) => {
    if (a.scheduledStart && b.scheduledStart) {
      return a.scheduledStart.localeCompare(b.scheduledStart);
    }
    if (a.scheduledStart) return -1;
    if (b.scheduledStart) return 1;
    return 0;
  });

  const items = combined.map((item, idx) => ({ ...item, position: idx }));
  const totalScheduledMinutes = fixedOverlapMinutes + scheduledFlexibleMinutes;
  const unallocatedBufferMinutes = Math.max(0, availableMinutes - scheduledFlexibleMinutes);

  const priorityCount = items.filter((i) => i.isPriority).length;
  const summaryParts = [
    `${items.length} ${items.length === 1 ? "item" : "items"} planned`,
    priorityCount > 0 ? `${priorityCount} ${priorityCount === 1 ? "priority" : "priorities"}` : null,
    totalScheduledMinutes > 0 ? `${formatDuration(totalScheduledMinutes)} scheduled` : null,
    unallocatedBufferMinutes > 0 ? `${formatDuration(unallocatedBufferMinutes)} open buffer` : null,
    conflicts.length > 0 ? `${conflicts.length} conflict${conflicts.length === 1 ? "" : "s"}` : null,
  ].filter(Boolean);

  return {
    planDate,
    items,
    conflicts,
    unscheduledTaskIds,
    metrics: {
      workWindowMinutes,
      fixedMinutes: fixedOverlapMinutes,
      availableMinutes,
      capacityBudgetMinutes,
      scheduledFlexibleMinutes,
      unallocatedBufferMinutes,
    },
    summary: summaryParts.join(" · "),
  };
}
