import { describe, expect, it } from "vitest";
import { eventInputSchema, reminderInputSchema } from "@/features/calendar/schemas";
import { computeSnoozeIso } from "@/lib/notifications/snooze";

describe("eventInputSchema", () => {
  it("accepts a valid event", () => {
    const res = eventInputSchema.safeParse({
      title: "Dentist",
      startAt: "2026-12-06T10:00:00.000Z",
      endAt: "2026-12-06T11:00:00.000Z",
    });
    expect(res.success).toBe(true);
  });

  it("rejects endAt earlier than or equal to startAt", () => {
    const res = eventInputSchema.safeParse({
      title: "Invalid",
      startAt: "2026-12-06T11:00:00.000Z",
      endAt: "2026-12-06T10:00:00.000Z",
    });
    expect(res.success).toBe(false);
  });
});

describe("reminderInputSchema", () => {
  it("validates reminder fields", () => {
    expect(
      reminderInputSchema.safeParse({
        title: "Follow up with Sam",
        remindAt: "2026-12-06T15:00:00.000Z",
        reminderType: "follow_up",
      }).success,
    ).toBe(true);

    expect(
      reminderInputSchema.safeParse({
        title: "",
        remindAt: "2026-12-06T15:00:00.000Z",
      }).success,
    ).toBe(false);
  });
});

describe("computeSnoozeIso", () => {
  const now = new Date("2026-12-05T14:00:00.000Z");

  it("adds 1h and 3h accurately", () => {
    expect(computeSnoozeIso("1h", "UTC", now)).toBe("2026-12-05T15:00:00.000Z");
    expect(computeSnoozeIso("3h", "UTC", now)).toBe("2026-12-05T17:00:00.000Z");
  });

  it("snoozes to 09:00 tomorrow in the user's timezone", () => {
    // America/New_York in December is EST (UTC-5), so 09:00 local = 14:00Z
    expect(computeSnoozeIso("tomorrow_morning", "America/New_York", now)).toBe(
      "2026-12-06T14:00:00.000Z",
    );
  });
});
