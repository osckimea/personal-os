import { z } from "zod";

const optionalUuid = z
  .union([z.uuid(), z.literal(""), z.null(), z.undefined()])
  .optional()
  .transform((v) => (v ? v : null));

export const NOTE_TYPES = ["note", "idea", "reference"] as const;
export type NoteType = (typeof NOTE_TYPES)[number];

export const noteInputSchema = z.object({
  title: z
    .string()
    .trim()
    .max(500)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null)),
  content: z.string().trim().min(1, "Write some content.").max(100000),
  noteType: z.enum(NOTE_TYPES).default("note"),
  url: z
    .union([z.string().trim(), z.null(), z.undefined()])
    .optional()
    .transform((v) => (v ? v : null))
    .refine(
      (v) => v === null || /^https?:\/\/.+/i.test(v),
      "URL must start with http:// or https://",
    ),
  categoryId: optionalUuid,
});

export type NoteInput = z.infer<typeof noteInputSchema>;
