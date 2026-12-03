import { z } from "zod";

export const INBOX_ITEM_TYPES = [
  "unclassified",
  "task",
  "event",
  "note",
  "idea",
  "goal",
] as const;

export type InboxItemType = (typeof INBOX_ITEM_TYPES)[number];

export const captureInboxSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Write something to capture.")
    .max(10000, "Keep it under 10,000 characters."),
  itemType: z.enum(INBOX_ITEM_TYPES).default("unclassified"),
});

export const classifyInboxSchema = z.object({
  id: z.uuid(),
  itemType: z.enum(INBOX_ITEM_TYPES),
});

export const convertInboxToNoteSchema = z.object({
  inboxItemId: z.uuid(),
  title: z.string().trim().max(500).optional().nullable(),
  content: z.string().trim().min(1).max(100000).optional(),
  noteType: z.enum(["note", "idea", "reference"]).default("note"),
  categoryId: z.uuid().nullable().optional(),
});
