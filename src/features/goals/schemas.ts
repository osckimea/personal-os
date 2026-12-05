import { z } from "zod";

const optionalUuid = z
  .union([z.uuid(), z.literal(""), z.null(), z.undefined()])
  .optional()
  .transform((v) => (v ? v : null));

export const GOAL_STATUSES = ["active", "paused", "achieved", "abandoned"] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];

export const goalInputSchema = z.object({
  title: z.string().trim().min(1, "Enter a goal title.").max(500),
  description: z
    .string()
    .trim()
    .max(5000)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null)),
  categoryId: optionalUuid,
  status: z.enum(GOAL_STATUSES).default("active"),
  targetDate: z
    .union([z.string().trim(), z.null(), z.undefined()])
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Use YYYY-MM-DD."),
});

export type GoalInput = z.infer<typeof goalInputSchema>;

export const milestoneInputSchema = z.object({
  goalId: z.uuid(),
  title: z.string().trim().min(1, "Enter a milestone.").max(500),
  targetDate: z
    .union([z.string().trim(), z.null(), z.undefined()])
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Use YYYY-MM-DD."),
});

export const HABIT_CADENCES = ["daily", "weekdays", "weekly"] as const;
export type HabitCadence = (typeof HABIT_CADENCES)[number];

export const habitInputSchema = z.object({
  title: z.string().trim().min(1, "Enter a habit title.").max(200),
  categoryId: optionalUuid,
  goalId: optionalUuid,
  cadence: z.enum(HABIT_CADENCES).default("daily"),
  targetPerWeek: z.coerce.number().int().min(1).max(7).default(7),
});

export type HabitInput = z.infer<typeof habitInputSchema>;

export const weeklyReflectionSchema = z.object({
  weekOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  wins: z.string().trim().min(1, "Note at least one win or observation.").max(5000),
  challenges: z.string().trim().max(5000).optional().default(""),
  nextFocus: z.string().trim().max(5000).optional().default(""),
});

export type WeeklyReflectionInput = z.infer<typeof weeklyReflectionSchema>;
