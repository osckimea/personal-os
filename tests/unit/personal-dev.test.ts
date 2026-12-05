import { describe, expect, it } from "vitest";
import { computeHabitStats, last7DateKeys } from "@/lib/habits";
import { goalInputSchema, habitInputSchema } from "@/features/goals/schemas";
import { noteInputSchema } from "@/features/knowledge/schemas";

describe("computeHabitStats", () => {
  it("counts consecutive done days and preserves streak across skipped days", () => {
    const stats = computeHabitStats(
      [
        { log_date: "2026-12-05", status: "done" },
        { log_date: "2026-12-04", status: "skipped" },
        { log_date: "2026-12-03", status: "done" },
        { log_date: "2026-12-02", status: "done" },
        // gap on Dec 1 breaks streak
        { log_date: "2026-11-30", status: "done" },
      ],
      "2026-12-05",
    );

    expect(stats.currentStreak).toBe(3);
    expect(stats.doneLast30Days).toBe(4);
    expect(stats.completionRate30d).toBe(13);
  });

  it("keeps streak active from yesterday if today has not been logged yet", () => {
    const stats = computeHabitStats(
      [
        { log_date: "2026-12-04", status: "done" },
        { log_date: "2026-12-03", status: "done" },
      ],
      "2026-12-05",
    );
    expect(stats.currentStreak).toBe(2);
  });

  it("returns 7 ascending date keys ending on today", () => {
    const keys = last7DateKeys("2026-12-05");
    expect(keys).toHaveLength(7);
    expect(keys[0]).toBe("2026-11-29");
    expect(keys[6]).toBe("2026-12-05");
  });
});

describe("Phase 5 schemas", () => {
  it("validates goals, habits, and reference URLs", () => {
    expect(goalInputSchema.safeParse({ title: "Read 12 books" }).success).toBe(true);
    expect(habitInputSchema.safeParse({ title: "Walk 20 min" }).success).toBe(true);
    expect(
      noteInputSchema.safeParse({
        content: "Great guide",
        noteType: "reference",
        url: "not-a-url",
      }).success,
    ).toBe(false);
    expect(
      noteInputSchema.safeParse({
        content: "Great guide",
        noteType: "reference",
        url: "https://example.com/guide",
      }).success,
    ).toBe(true);
  });
});
