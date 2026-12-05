import { describe, expect, it } from "vitest";
import { detectNeglectedResponsibilities } from "@/lib/planning/insights";
import { proposedActionSchema } from "@/lib/ai/schemas";

describe("detectNeglectedResponsibilities", () => {
  const now = new Date("2026-12-05T12:00:00.000Z");

  it("flags repeatedly deferred tasks, stale inbox items, approaching goals, and slipping habits", () => {
    const insights = detectNeglectedResponsibilities({
      now,
      todayKey: "2026-12-05",
      tasks: [
        { id: "t1", title: "Call insurance", status: "deferred", defer_count: 3 },
        { id: "t2", title: "Done task", status: "completed", defer_count: 4 },
      ],
      inboxItems: [
        { id: "i1", content: "Old note", status: "unprocessed", created_at: "2026-12-01T10:00:00.000Z" },
      ],
      goals: [
        {
          id: "g1",
          title: "Launch portfolio",
          status: "active",
          target_date: "2026-12-12",
          milestones: [{ completed_at: null }],
        },
      ],
      habits: [
        {
          id: "h1",
          title: "Stretch",
          is_active: true,
          created_at: "2026-11-20T08:00:00.000Z",
          stats: { statusByDate: { "2026-12-01": "done" } },
        },
      ],
    });

    expect(insights.map((i) => i.kind)).toEqual([
      "repeatedly_deferred",
      "stale_inbox",
      "approaching_goal",
      "slipping_habit",
    ]);
  });

  it("returns empty when everything is on track", () => {
    const insights = detectNeglectedResponsibilities({
      now,
      todayKey: "2026-12-05",
      tasks: [{ id: "t1", title: "Normal", status: "pending", defer_count: 0 }],
      inboxItems: [
        { id: "i1", content: "Fresh", status: "unprocessed", created_at: "2026-12-05T10:00:00.000Z" },
      ],
      goals: [],
      habits: [
        {
          id: "h1",
          title: "Walk",
          is_active: true,
          created_at: "2026-11-20T08:00:00.000Z",
          stats: { statusByDate: { "2026-12-05": "done" } },
        },
      ],
    });
    expect(insights).toEqual([]);
  });
});

describe("cross-module AI action schemas", () => {
  it("validates create_reminder, create_goal, and create_event", () => {
    expect(
      proposedActionSchema.safeParse({
        type: "create_reminder",
        label: "Remind tomorrow",
        title: "Call dentist",
        remindAt: "2026-12-06T09:00:00.000Z",
      }).success,
    ).toBe(true);

    expect(
      proposedActionSchema.safeParse({
        type: "create_goal",
        label: "Create goal: Save $5k",
        title: "Save $5k",
        targetDate: "2027-06-01",
      }).success,
    ).toBe(true);

    expect(
      proposedActionSchema.safeParse({
        type: "create_event",
        label: "Schedule sync",
        title: "Sync",
        startAt: "2026-12-06T10:00:00.000Z",
        endAt: "2026-12-06T11:00:00.000Z",
      }).success,
    ).toBe(true);
  });
});
