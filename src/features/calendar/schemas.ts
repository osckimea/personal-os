import { z } from "zod";

const optionalUuid = z
  .union([z.uuid(), z.literal(""), z.null(), z.undefined()])
  .optional()
  .transform((v) => (v ? v : null));

const isoDatetime = z
  .string()
  .trim()
  .min(1, "Enter a date and time.")
  .transform((v) => {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? "__invalid__" : d.toISOString();
  })
  .refine((v) => v !== "__invalid__", "Invalid date or time.");

export const eventInputSchema = z
  .object({
    title: z.string().trim().min(1, "Enter an event title.").max(500),
    description: z
      .string()
      .trim()
      .max(5000)
      .optional()
      .nullable()
      .transform((v) => (v ? v : null)),
    location: z
      .string()
      .trim()
      .max(500)
      .optional()
      .nullable()
      .transform((v) => (v ? v : null)),
    startAt: isoDatetime,
    endAt: isoDatetime,
    isAllDay: z.boolean().default(false),
    categoryId: optionalUuid,
  })
  .refine((d) => new Date(d.endAt).getTime() > new Date(d.startAt).getTime(), {
    path: ["endAt"],
    message: "End time must be after start time.",
  });

export type EventInput = z.infer<typeof eventInputSchema>;

export const REMINDER_TYPES = ["deadline", "follow_up", "overdue", "event", "custom"] as const;
export type ReminderType = (typeof REMINDER_TYPES)[number];

export const reminderInputSchema = z.object({
  title: z.string().trim().min(1, "Enter a reminder title.").max(500),
  remindAt: isoDatetime,
  reminderType: z.enum(REMINDER_TYPES).default("custom"),
  taskId: optionalUuid,
  eventId: optionalUuid,
});

export type ReminderInput = z.infer<typeof reminderInputSchema>;
