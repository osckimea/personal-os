import { describe, expect, it } from "vitest";
import { generateDailyPlan } from "@/lib/planning/engine";
import { DEFAULT_PLANNING_PREFERENCES, planningPreferencesSchema } from "@/lib/planning/preferences";
import type { PlanningTask, PlanningEvent } from "@/lib/planning/types";

const BASE_DATE = "2026-12-05";
const MORNING_NOW = new Date("2026-12-05T07:30:00.000Z");

function makeTask(overrides: Partial<PlanningTask> & { id: string; title: string }): PlanningTask {
  return {
    priority: "normal",
    status: "pending",
    dueAt: null,
    estimatedMinutes: 30,
    schedulingType: "flexible",
    scheduledStart: null,
    scheduledEnd: null,
    projectId: null,
    deferCount: 0,
    hasRecurrence: false,
    createdAt: "2026-12-01T08:00:00.000Z",
    ...overrides,
  };
}

describe("generateDailyPlan", () => {
  it("keeps fixed events locked and schedules flexible tasks around them without overlap", () => {
    const events: PlanningEvent[] = [
      {
        id: "ev-1",
        title: "Dentist",
        startAt: "2026-12-05T09:15:00.000Z",
        endAt: "2026-12-05T10:15:00.000Z",
        isAllDay: false,
      },
    ];
    const tasks: PlanningTask[] = [
      makeTask({ id: "t-1", title: "Write report", estimatedMinutes: 60, priority: "high" }),
    ];

    const plan = generateDailyPlan({
      planDate: BASE_DATE,
      timeZone: "UTC",
      now: MORNING_NOW,
      preferences: DEFAULT_PLANNING_PREFERENCES,
      tasks,
      events,
    });

    expect(plan.conflicts).toHaveLength(0);
    const evItem = plan.items.find((i) => i.eventId === "ev-1")!;
    const taskItem = plan.items.find((i) => i.taskId === "t-1")!;
    expect(evItem.scheduledStart).toBe("2026-12-05T09:15:00.000Z");
    expect(evItem.scheduledEnd).toBe("2026-12-05T10:15:00.000Z");

    // 09:00-09:15 (only 5m before buffer) is too short for 60m, so task must start after 10:15 + 10m buffer = 10:25
    expect(new Date(taskItem.scheduledStart!).getTime()).toBeGreaterThanOrEqual(
      new Date("2026-12-05T10:25:00.000Z").getTime(),
    );
  });

  it("detects overlapping fixed commitments without moving them", () => {
    const events: PlanningEvent[] = [
      {
        id: "ev-1",
        title: "Standup",
        startAt: "2026-12-05T10:00:00.000Z",
        endAt: "2026-12-05T11:00:00.000Z",
        isAllDay: false,
      },
    ];
    const tasks: PlanningTask[] = [
      makeTask({
        id: "t-fixed",
        title: "Client call",
        schedulingType: "fixed",
        scheduledStart: "2026-12-05T10:30:00.000Z",
        scheduledEnd: "2026-12-05T11:30:00.000Z",
      }),
    ];

    const plan = generateDailyPlan({
      planDate: BASE_DATE,
      timeZone: "UTC",
      now: MORNING_NOW,
      preferences: DEFAULT_PLANNING_PREFERENCES,
      tasks,
      events,
    });

    expect(plan.conflicts).toHaveLength(1);
    expect(plan.conflicts[0].first.title).toBe("Standup");
    expect(plan.conflicts[0].second.title).toBe("Client call");
  });

  it("ranks overdue and urgent tasks above low-priority tasks and boosts deferred tasks", () => {
    const tasks: PlanningTask[] = [
      makeTask({ id: "t-low", title: "Organize desk", priority: "low" }),
      makeTask({ id: "t-deferred", title: "Call bank", priority: "normal", deferCount: 3 }),
      makeTask({
        id: "t-overdue",
        title: "Pay tax bill",
        priority: "urgent",
        dueAt: "2026-12-04T17:00:00.000Z",
      }),
    ];

    const plan = generateDailyPlan({
      planDate: BASE_DATE,
      timeZone: "UTC",
      now: MORNING_NOW,
      preferences: { ...DEFAULT_PLANNING_PREFERENCES, maxDailyPriorities: 2 },
      tasks,
      events: [],
    });

    expect(plan.items.map((i) => i.taskId)).toEqual(["t-overdue", "t-deferred", "t-low"]);
    expect(plan.items[0].isPriority).toBe(true);
    expect(plan.items[0].schedulingReason).toContain("Overdue");
    expect(plan.items[1].isPriority).toBe(true);
    expect(plan.items[1].schedulingReason).toContain("Deferred ×3");
    expect(plan.items[2].isPriority).toBe(false);
  });

  it("enforces maxAllocatedPercent so unallocated buffer time is always left open", () => {
    // 4-hour day (240 min), 50% cap = 120 min max flexible budget
    const tasks = Array.from({ length: 5 }, (_, i) =>
      makeTask({ id: `t-${i}`, title: `Task ${i}`, estimatedMinutes: 60 }),
    );

    const plan = generateDailyPlan({
      planDate: BASE_DATE,
      timeZone: "UTC",
      now: MORNING_NOW,
      preferences: {
        dayStart: "09:00",
        dayEnd: "13:00",
        bufferMinutes: 0,
        maxAllocatedPercent: 50,
        defaultTaskMinutes: 30,
        maxDailyPriorities: 3,
      },
      tasks,
      events: [],
    });

    expect(plan.metrics.scheduledFlexibleMinutes).toBe(120);
    expect(plan.metrics.unallocatedBufferMinutes).toBe(120);
    expect(plan.items).toHaveLength(2);
    expect(plan.unscheduledTaskIds).toHaveLength(3);
  });

  it("schedules mid-day flexible tasks after current time rather than in the past", () => {
    const midDayNow = new Date("2026-12-05T13:07:00.000Z"); // rounds up to 13:15Z
    const plan = generateDailyPlan({
      planDate: BASE_DATE,
      timeZone: "UTC",
      now: midDayNow,
      preferences: DEFAULT_PLANNING_PREFERENCES,
      tasks: [makeTask({ id: "t-1", title: "Afternoon task", estimatedMinutes: 30 })],
      events: [],
    });

    expect(plan.items[0].scheduledStart).toBe("2026-12-05T13:15:00.000Z");
    expect(plan.items[0].scheduledEnd).toBe("2026-12-05T13:45:00.000Z");
  });
});

describe("planningPreferencesSchema", () => {
  it("rejects dayEnd earlier than or equal to dayStart", () => {
    expect(planningPreferencesSchema.safeParse({ dayStart: "18:00", dayEnd: "09:00" }).success).toBe(false);
    expect(planningPreferencesSchema.safeParse({ dayStart: "09:00", dayEnd: "17:30" }).success).toBe(true);
  });
});
