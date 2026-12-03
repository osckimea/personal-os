import { describe, expect, it } from "vitest";
import { computeNextOccurrence, formatRecurrence, parseRecurrenceRule } from "@/lib/recurrence";
import { taskInputSchema, projectInputSchema, categoryInputSchema } from "@/features/tasks/schemas";
import { captureInboxSchema } from "@/features/inbox/schemas";

describe("computeNextOccurrence", () => {
  it("advances daily by interval", () => {
    const start = new Date(Date.UTC(2026, 10, 30, 9, 0)); // 2026-11-30 09:00Z
    const next = computeNextOccurrence(start, { frequency: "daily", interval: 3 }, "UTC");
    expect(next?.toISOString()).toBe("2026-12-03T09:00:00.000Z");
  });

  it("advances weekly without daysOfWeek by 7*interval days", () => {
    const start = new Date(Date.UTC(2026, 10, 30, 9, 0)); // Mon 2026-11-30
    const next = computeNextOccurrence(start, { frequency: "weekly", interval: 2 }, "UTC");
    expect(next?.toISOString()).toBe("2026-12-14T09:00:00.000Z");
  });

  it("picks the next matching weekday in the same week, then wraps by interval", () => {
    const mon = new Date(Date.UTC(2026, 10, 30, 10, 0)); // Mon (1)
    const rule = { frequency: "weekly" as const, interval: 1, daysOfWeek: [1, 3, 5] };
    const wed = computeNextOccurrence(mon, rule, "UTC");
    expect(wed?.toISOString()).toBe("2026-12-02T10:00:00.000Z");
    const fri = computeNextOccurrence(wed!, rule, "UTC");
    expect(fri?.toISOString()).toBe("2026-12-04T10:00:00.000Z");
    const nextMon = computeNextOccurrence(fri!, rule, "UTC");
    expect(nextMon?.toISOString()).toBe("2026-12-07T10:00:00.000Z");
  });

  it("clamps month-end dates (Jan 31 -> Feb 28 in non-leap year, Feb 29 in leap year)", () => {
    const jan31_2027 = new Date(Date.UTC(2027, 0, 31, 8, 0));
    const feb2027 = computeNextOccurrence(jan31_2027, { frequency: "monthly", interval: 1 }, "UTC");
    expect(feb2027?.toISOString()).toBe("2027-02-28T08:00:00.000Z");

    const jan31_2028 = new Date(Date.UTC(2028, 0, 31, 8, 0));
    const feb2028 = computeNextOccurrence(jan31_2028, { frequency: "monthly", interval: 1 }, "UTC");
    expect(feb2028?.toISOString()).toBe("2028-02-29T08:00:00.000Z");
  });

  it("returns null once next occurrence exceeds endDate", () => {
    const start = new Date(Date.UTC(2026, 11, 1, 9, 0));
    const next = computeNextOccurrence(
      start,
      { frequency: "daily", interval: 5, endDate: "2026-12-04" },
      "UTC",
    );
    expect(next).toBeNull();
  });

  it("preserves local wall-clock hour across DST in America/New_York", () => {
    // 2026-11-01 is US fall-back day (EDT -04 -> EST -05).
    // 2026-10-31 09:00 EDT = 13:00Z; next day 09:00 EST = 14:00Z.
    const beforeDst = new Date(Date.UTC(2026, 9, 31, 13, 0));
    const afterDst = computeNextOccurrence(beforeDst, { frequency: "daily", interval: 1 }, "America/New_York");
    expect(afterDst?.toISOString()).toBe("2026-11-01T14:00:00.000Z");
  });
});

describe("formatRecurrence & parseRecurrenceRule", () => {
  it("formats rules readably", () => {
    expect(formatRecurrence({ frequency: "daily", interval: 1 })).toBe("Daily");
    expect(formatRecurrence({ frequency: "weekly", interval: 2, daysOfWeek: [1, 3] })).toBe(
      "Every 2 weeks (Mon, Wed)",
    );
    expect(formatRecurrence({ frequency: "monthly", interval: 1, dayOfMonth: 15 })).toBe(
      "Monthly (day 15)",
    );
  });

  it("returns null for invalid json", () => {
    expect(parseRecurrenceRule({ frequency: "yearly" })).toBeNull();
    expect(parseRecurrenceRule(null)).toBeNull();
  });
});

describe("Phase 1 schemas", () => {
  it("requires scheduledStart when schedulingType is fixed", () => {
    const res = taskInputSchema.safeParse({
      title: "Dentist",
      schedulingType: "fixed",
      scheduledStart: null,
    });
    expect(res.success).toBe(false);
  });

  it("rejects scheduledEnd before scheduledStart", () => {
    const res = taskInputSchema.safeParse({
      title: "Call",
      schedulingType: "fixed",
      scheduledStart: "2026-12-05T14:00:00.000Z",
      scheduledEnd: "2026-12-05T13:00:00.000Z",
    });
    expect(res.success).toBe(false);
  });

  it("validates inbox capture, project, and category schemas", () => {
    expect(captureInboxSchema.safeParse({ content: "  " }).success).toBe(false);
    expect(captureInboxSchema.safeParse({ content: "Buy milk" }).success).toBe(true);
    expect(projectInputSchema.safeParse({ name: "Launch" }).success).toBe(true);
    expect(categoryInputSchema.safeParse({ name: "Focus", color: "not-a-hex" }).success).toBe(false);
    expect(categoryInputSchema.safeParse({ name: "Focus", color: "#10b981" }).success).toBe(true);
  });
});
