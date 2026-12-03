import { z } from "zod";
import { recurrenceRuleSchema } from "@/lib/recurrence";

export const TASK_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_STATUSES = [
  "inbox",
  "pending",
  "in_progress",
  "waiting",
  "completed",
  "deferred",
  "cancelled",
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const SCHEDULING_TYPES = ["flexible", "fixed"] as const;
export type SchedulingType = (typeof SCHEDULING_TYPES)[number];

const optionalUuid = z
  .union([z.uuid(), z.literal(""), z.null(), z.undefined()])
  .optional()
  .transform((v) => (v ? v : null));

const optionalIsoDatetime = z
  .union([z.string().trim(), z.null(), z.undefined()])
  .optional()
  .transform((v) => {
    if (!v) return null;
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? "__invalid__" : d.toISOString();
  })
  .refine((v) => v !== "__invalid__", "Invalid date or time.");

const optionalMinutes = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .optional()
  .transform((v) => {
    if (v === "" || v === null || v === undefined) return null;
    const n = typeof v === "number" ? v : Number(v);
    return Number.isFinite(n) ? Math.trunc(n) : Number.NaN;
  })
  .refine((v) => v === null || (Number.isInteger(v) && v > 0 && v <= 1440), "Enter between 1 and 1440 minutes.");

export const taskInputSchema = z
  .object({
    title: z.string().trim().min(1, "Enter a title.").max(500, "Keep it under 500 characters."),
    description: z
      .string()
      .trim()
      .max(10000)
      .optional()
      .nullable()
      .transform((v) => (v ? v : null)),
    categoryId: optionalUuid,
    projectId: optionalUuid,
    parentTaskId: optionalUuid,
    priority: z.enum(TASK_PRIORITIES).default("normal"),
    dueAt: optionalIsoDatetime,
    estimatedMinutes: optionalMinutes,
    schedulingType: z.enum(SCHEDULING_TYPES).default("flexible"),
    scheduledStart: optionalIsoDatetime,
    scheduledEnd: optionalIsoDatetime,
    recurrenceRule: recurrenceRuleSchema.nullable().optional(),
  })
  .refine((d) => d.schedulingType !== "fixed" || d.scheduledStart !== null, {
    path: ["scheduledStart"],
    message: "Fixed tasks require a start time.",
  })
  .refine(
    (d) => !d.scheduledStart || !d.scheduledEnd || new Date(d.scheduledEnd) > new Date(d.scheduledStart),
    {
      path: ["scheduledEnd"],
      message: "End time must be after start time.",
    },
  );

export type TaskInput = z.infer<typeof taskInputSchema>;

export const subtaskInputSchema = z.object({
  parentTaskId: z.uuid(),
  title: z.string().trim().min(1, "Enter a subtask.").max(500),
});

export const PROJECT_STATUSES = ["active", "on_hold", "completed", "archived"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const projectInputSchema = z.object({
  name: z.string().trim().min(1, "Enter a project name.").max(200),
  description: z
    .string()
    .trim()
    .max(5000)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null)),
  categoryId: optionalUuid,
  status: z.enum(PROJECT_STATUSES).default("active"),
  targetDate: z
    .union([z.string().trim(), z.null(), z.undefined()])
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Use YYYY-MM-DD."),
});

export type ProjectInput = z.infer<typeof projectInputSchema>;

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1, "Enter a category name.").max(60),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Pick a valid hex color.")
    .default("#6366f1"),
});

export type CategoryInput = z.infer<typeof categoryInputSchema>;
