import { z } from "zod";

const hhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const planningPreferencesSchema = z
  .object({
    dayStart: z.string().regex(hhmmRegex, "Use HH:MM (24-hour).").default("09:00"),
    dayEnd: z.string().regex(hhmmRegex, "Use HH:MM (24-hour).").default("18:00"),
    bufferMinutes: z.coerce.number().int().min(0).max(60).default(10),
    maxAllocatedPercent: z.coerce.number().int().min(25).max(95).default(75),
    defaultTaskMinutes: z.coerce.number().int().min(5).max(240).default(30),
    maxDailyPriorities: z.coerce.number().int().min(1).max(7).default(3),
  })
  .refine((d) => toMinutesOfDay(d.dayEnd) > toMinutesOfDay(d.dayStart), {
    path: ["dayEnd"],
    message: "End of day must be after start of day.",
  });

export type PlanningPreferences = z.infer<typeof planningPreferencesSchema>;

export const DEFAULT_PLANNING_PREFERENCES: PlanningPreferences = {
  dayStart: "09:00",
  dayEnd: "18:00",
  bufferMinutes: 10,
  maxAllocatedPercent: 75,
  defaultTaskMinutes: 30,
  maxDailyPriorities: 3,
};

export function toMinutesOfDay(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/** Safely extracts `preferences.planning` from a `profiles.preferences` JSONB value. */
export function parsePlanningPreferences(profilePreferences: unknown): PlanningPreferences {
  if (!profilePreferences || typeof profilePreferences !== "object") {
    return DEFAULT_PLANNING_PREFERENCES;
  }
  const raw = (profilePreferences as Record<string, unknown>).planning;
  const parsed = planningPreferencesSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : DEFAULT_PLANNING_PREFERENCES;
}
