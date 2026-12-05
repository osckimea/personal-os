import { z } from "zod";

// -----------------------------------------------------------------------------
// 1. Inbox AI categorization & multi-item extraction
// -----------------------------------------------------------------------------

export const inboxSuggestionSchema = z.object({
  itemType: z.enum(["task", "event", "note", "idea", "goal"]),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).nullable().optional(),
  priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
  dueAt: z.string().nullable().optional(),
  estimatedMinutes: z.number().int().min(1).max(1440).nullable().optional(),
  categoryHint: z.string().trim().max(60).nullable().optional(),
  missingDetails: z.string().trim().max(300).nullable().optional(),
});

export const inboxAnalysisSchema = z.object({
  primaryType: z.enum(["task", "event", "note", "idea", "goal", "multiple", "unclassified"]),
  confidence: z.number().min(0).max(1),
  summary: z.string().trim().min(1).max(500),
  suggestions: z.array(inboxSuggestionSchema).min(1).max(8),
  clarifyingQuestions: z.array(z.string().trim().min(1).max(300)).max(5).default([]),
});

export type InboxSuggestion = z.infer<typeof inboxSuggestionSchema>;
export type InboxAnalysis = z.infer<typeof inboxAnalysisSchema>;

// -----------------------------------------------------------------------------
// 2. Task breakdown into actionable subtasks
// -----------------------------------------------------------------------------

export const taskBreakdownSchema = z.object({
  subtasks: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(200),
        estimatedMinutes: z.number().int().min(1).max(240).nullable().optional(),
      }),
    )
    .min(1)
    .max(8),
});

export type TaskBreakdown = z.infer<typeof taskBreakdownSchema>;

// -----------------------------------------------------------------------------
// 3. Today AI briefing & priority recommendations
// -----------------------------------------------------------------------------

export const dailyBriefingSchema = z.object({
  summary: z.string().trim().min(1).max(1000),
  recommendations: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(200),
        reason: z.string().trim().min(1).max(300),
      }),
    )
    .max(5),
});

export type DailyBriefing = z.infer<typeof dailyBriefingSchema>;

// -----------------------------------------------------------------------------
// 4. Global AI Assistant controlled actions (strict allowlist, never raw DB)
// -----------------------------------------------------------------------------

export const proposedActionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("create_task"),
    label: z.string().trim().min(1).max(200),
    title: z.string().trim().min(1).max(500),
    priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
    dueAt: z.string().nullable().optional(),
    estimatedMinutes: z.number().int().min(1).max(1440).nullable().optional(),
    categoryName: z.string().trim().max(60).nullable().optional(),
  }),
  z.object({
    type: z.literal("reschedule_task"),
    label: z.string().trim().min(1).max(200),
    taskId: z.uuid(),
    taskTitle: z.string().trim().min(1).max(500),
    dueAt: z.string().nullable().optional(),
    scheduledStart: z.string().nullable().optional(),
    scheduledEnd: z.string().nullable().optional(),
  }),
  z.object({
    type: z.literal("complete_task"),
    label: z.string().trim().min(1).max(200),
    taskId: z.uuid(),
    taskTitle: z.string().trim().min(1).max(500),
  }),
  z.object({
    type: z.literal("defer_task"),
    label: z.string().trim().min(1).max(200),
    taskId: z.uuid(),
    taskTitle: z.string().trim().min(1).max(500),
  }),
  z.object({
    type: z.literal("capture_inbox"),
    label: z.string().trim().min(1).max(200),
    content: z.string().trim().min(1).max(10000),
  }),
  z.object({
    type: z.literal("create_note"),
    label: z.string().trim().min(1).max(200),
    title: z.string().trim().max(500).nullable().optional(),
    content: z.string().trim().min(1).max(100000),
    noteType: z.enum(["note", "idea", "reference"]).default("note"),
  }),
  z.object({
    type: z.literal("create_reminder"),
    label: z.string().trim().min(1).max(200),
    title: z.string().trim().min(1).max(500),
    remindAt: z.string().min(1),
    reminderType: z.enum(["deadline", "follow_up", "custom"]).default("follow_up"),
    taskId: z.uuid().nullable().optional(),
  }),
  z.object({
    type: z.literal("create_goal"),
    label: z.string().trim().min(1).max(200),
    title: z.string().trim().min(1).max(500),
    description: z.string().trim().max(5000).nullable().optional(),
    targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  }),
  z.object({
    type: z.literal("create_event"),
    label: z.string().trim().min(1).max(200),
    title: z.string().trim().min(1).max(500),
    startAt: z.string().min(1),
    endAt: z.string().min(1),
    location: z.string().trim().max(500).nullable().optional(),
  }),
]);

export type ProposedAction = z.infer<typeof proposedActionSchema>;

export const assistantTurnSchema = z.object({
  reply: z.string().trim().min(1).max(4000),
  clarifyingQuestion: z.string().trim().max(500).nullable().optional(),
  proposedActions: z.array(proposedActionSchema).max(5).default([]),
});

export type AssistantTurn = z.infer<typeof assistantTurnSchema>;
